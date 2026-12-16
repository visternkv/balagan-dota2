//go:build windows

// Balagan is an out-of-process companion. All interaction with other windows
// is limited to the foreground title and an ordinary desktop screenshot.
package main

import (
	"bytes"
	"carnival/live"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"embed"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"log"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"time"
	"unsafe"

	"github.com/jchv/go-webview2/pkg/edge"
	"github.com/kbinani/screenshot"
	"github.com/lxn/win"
	"golang.org/x/sys/windows"
)

//go:embed bundle
var assets embed.FS

type position struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}
type dragOrigin struct {
	ptr    win.POINT
	rect   win.RECT
	screen image.Rectangle
	key    string
}
type panel struct {
	Key     string    `json:"key"`
	Edit    string    `json:"edit"`
	Place   *position `json:"place"`
	Anchor  *live.Box `json:"anchor"`
	Shop    bool      `json:"shop"`
	Live    bool      `json:"live"`
	Content string    `json:"content"`
	W       int       `json:"w"`
	H       int       `json:"h"`
}
type message struct {
	Augment  *panel          `json:"augment"`
	Special2 *panel          `json:"special2"`
	Special  *panel          `json:"special"`
	Tracker  *panel          `json:"tracker"`
	Page     string          `json:"page"`
	ID       int             `json:"id"`
	Enabled  bool            `json:"enabled"`
	Monitor  int             `json:"monitor"`
	Type     string          `json:"type"`
	State    json.RawMessage `json:"state"`
	Items    *panel          `json:"items"`
	Picks    *panel          `json:"picks"`
	Message  string          `json:"message"`
}
type prefs struct {
	Lang    string `json:"lang"`
	Control int    `json:"control"`
	Monitor int    `json:"monitor"`
	Corner  int    `json:"corner"`
	Scale   int    `json:"scale"`
	Auto    bool   `json:"auto"`
}
type view struct {
	drag    *dragOrigin
	hwnd    win.HWND
	browser *edge.Chromium
	ready   bool
	data    *panel
	sent    *panel
}

var (
	user                                                            = windows.NewLazySystemDLL("user32.dll")
	getTitle                                                        = user.NewProc("GetWindowTextW")
	registerKey                                                     = user.NewProc("RegisterHotKey")
	setAlpha                                                        = user.NewProc("SetLayeredWindowAttributes")
	primary, shopping, choices, tracker, augment, special, special2 view
	windowsByID                                                     = map[win.HWND]*view{}
	className                                                       = wide("BalaganHelperWindow")
	folder, endpoint, localUI, webProfile                           string
	fallbackShown                                                   bool
	preferences                                                     = prefs{Monitor: -1}
	gameScreen                                                      int
	state                                                           json.RawMessage
	keyErrors                                                       []string
	keys                                                            = []byte{'R', 'B', 'X', 'W', 'V', 'N'}
	shots                                                           = make(chan frame, 1)
	busy                                                            atomic.Bool
	lastScan                                                        time.Time
)

const frameMsg = win.WM_APP + 74

type frame struct {
	JPG  string `json:"jpg"`
	Auto bool   `json:"auto"`
}

func wide(v string) *uint16 { return windows.StringToUTF16Ptr(v) }
func encode(x any) string   { b, _ := json.Marshal(x); return string(b) }
func fatal(s string) {
	win.MessageBox(0, wide(s), wide("Балаган"), win.MB_ICONERROR)
	os.Exit(1)
}
func (v *view) send(kind string, data any) {
	if v.ready {
		// Chromium may normalize escape sequences and the drive letter on Windows.
		v.browser.Eval("if(location.protocol==='file:' && decodeURI(location.href).toLowerCase()===decodeURI(new URL(" + encode(endpoint) + ").href).toLowerCase())window.receive?.(" + encode(kind) + "," + encode(data) + ")")
	}
}
func display() image.Rectangle {
	idx := preferences.Monitor
	if idx < 0 {
		idx = gameScreen
	}
	b := screenshot.GetDisplayBounds(idx)
	if b.Empty() {
		b = screenshot.GetDisplayBounds(0)
	}
	return b
}

// Use native cursor coordinates in this DPI-aware process. Never forward
// mouse input to Dota or store any screen data in the settings.
func (v *view) move(phase string) {
	if v.data == nil || v.data.Edit == "" {
		return
	}
	var cur win.POINT
	if !win.GetCursorPos(&cur) {
		v.drag = nil
		return
	}
	if phase == "drag-start" {
		var rect win.RECT
		if win.GetWindowRect(v.hwnd, &rect) {
			v.drag = &dragOrigin{cur, rect, display(), v.data.Key}
		}
		return
	}
	d := v.drag
	if d == nil || phase != "drag-move" && phase != "drag-end" {
		return
	}
	r, b := d.rect, d.screen
	dx, dy := max(0, b.Dx()-int(r.Right-r.Left)), max(0, b.Dy()-int(r.Bottom-r.Top))
	x := min(dx, max(0, int(r.Left+cur.X-d.ptr.X)-b.Min.X))
	y := min(dy, max(0, int(r.Top+cur.Y-d.ptr.Y)-b.Min.Y))
	win.SetWindowPos(v.hwnd, win.HWND_TOPMOST, int32(b.Min.X+x), int32(b.Min.Y+y), 0, 0, win.SWP_NOACTIVATE|win.SWP_NOSIZE)
	if phase == "drag-end" {
		v.drag = nil
		p := &position{float64(x) / float64(max(1, dx)), float64(y) / float64(max(1, dy))}
		v.data.Place = p
		primary.send("moved", map[string]any{"key": d.key, "x": p.X, "y": p.Y})
	}
}
func (v *view) update(p *panel) {
	v.data = p
	if !v.ready {
		return
	}
	if p == nil || p.Content == "" {
		v.drag = nil
		v.sent = nil
		win.ShowWindow(v.hwnd, win.SW_HIDE)
		return
	}
	if p.W < 36 || p.W > 1500 || p.H < 30 || p.H > 420 {
		return
	}
	if v.drag != nil && p.Edit != "" && v.drag.key == p.Key {
		return
	}
	v.drag = nil
	style := win.GetWindowLong(v.hwnd, win.GWL_EXSTYLE)
	next := style | win.WS_EX_TRANSPARENT
	if p.Edit != "" {
		next &^= win.WS_EX_TRANSPARENT
	}
	if next != style {
		win.SetWindowLong(v.hwnd, win.GWL_EXSTYLE, next)
	}
	b := display()
	zoom := float64(preferences.Scale) / 100
	if zoom < .8 || zoom > 1.4 {
		zoom = 1
	}
	// Keep tiny overlays legible on high-resolution monitors.
	if b.Dy() >= 1440 {
		zoom *= float64(b.Dy()) / 1200
	}
	zoom = min(zoom, float64(b.Dx()-30)/float64(p.W))
	if p.Shop && preferences.Corner < 2 {
		zoom = min(zoom, max(.7, (float64(b.Dx())*.182-18)/float64(p.W)))
	}
	if v == &tracker {
		zoom = min(zoom, max(.69, (float64(b.Dx())*.174-12)/float64(p.W)), float64(b.Dy())*.57/float64(p.H))
	}
	w, h := int(zoom*float64(p.W)), int(zoom*float64(p.H))
	x, y := b.Max.X-w-16, b.Min.Y+22
	if v == &tracker {
		x = b.Min.X + 10
		if preferences.Corner%2 == 1 {
			x = b.Max.X - w - 10
		}
		y = b.Min.Y + int(float64(b.Dy())*.235)
	} else if a := p.Anchor; a != nil && a.X >= 0 && a.Y >= 0 && a.W > 0 && a.H > 0 && a.X+a.W <= 1.001 && a.Y+a.H <= 1 {
		x = b.Min.X + int(.5+a.X*float64(b.Dx()))
		y = b.Min.Y + int(.5+a.Y*float64(b.Dy()))
		w = int(.5 + a.W*float64(b.Dx()))
		h = int(.5 + a.H*float64(b.Dy()))
	} else if v == &choices {
		x = b.Min.X + (b.Dx()-w)/2
		y = b.Min.Y + max(4, b.Dy()/10-h)
		if shopping.data != nil && preferences.Corner < 2 {
			reserved := int(float64(shopping.data.W)*zoom) + 26
			available := b.Dx() - reserved - 10
			if available > 300 {
				if w > available {
					w = available
					h = w * p.H / p.W
				}
				x = b.Min.X + (b.Dx()-w)/2
				if preferences.Corner == 1 {
					x = max(x, b.Min.X+reserved)
				} else {
					x = min(x, b.Max.X-reserved-w)
				}
			}
		}
	} else {
		if preferences.Corner%2 == 1 {
			x = b.Min.X + 16
		}
		if preferences.Corner >= 2 {
			y = b.Max.Y - h - 40
		}
	}
	if pos := p.Place; pos != nil {
		x = b.Min.X + int(.5+max(0., min(1., pos.X))*float64(max(0, b.Dx()-w)))
		y = b.Min.Y + int(.5+max(0., min(1., pos.Y))*float64(max(0, b.Dy()-h)))
	}
	if old := v.sent; old == nil || old.W != p.W || old.H != p.H || old.Edit != p.Edit || old.Content != p.Content {
		v.browser.Eval(fmt.Sprintf("window.showPanel?.(%s,%d,%d,%s)", encode(p.Content), p.W, p.H, encode(p.Edit)))
		v.sent = p
	}
	win.SetWindowPos(v.hwnd, win.HWND_TOPMOST, int32(x), int32(y), int32(w), int32(h), win.SWP_NOACTIVATE|win.SWP_SHOWWINDOW)
}
func foregroundDota() bool {
	var title [260]uint16
	getTitle.Call(uintptr(win.GetForegroundWindow()), uintptr(unsafe.Pointer(&title[0])), uintptr(len(title)))
	t := strings.ToLower(windows.UTF16ToString(title[:]))
	return t == "dota 2" || strings.HasPrefix(t, "dota 2 -") || strings.HasPrefix(t, "dota 2 (")
}

// Remember the monitor with the game, including non-primary displays and
// desktops where the left monitor has a negative X coordinate.
func locateGame() {
	if preferences.Monitor >= 0 || !foregroundDota() {
		return
	}
	var r win.RECT
	if !win.GetWindowRect(win.GetForegroundWindow(), &r) {
		return
	}
	center := image.Pt(int(r.Left+r.Right)/2, int(r.Top+r.Bottom)/2)
	for i := 0; i < screenshot.NumActiveDisplays(); i++ {
		if center.In(screenshot.GetDisplayBounds(i)) {
			if i != gameScreen {
				gameScreen = i
				if tracker.data != nil {
					tracker.update(tracker.data)
				}
				if shopping.data != nil {
					shopping.update(shopping.data)
				}
				if choices.data != nil {
					choices.update(choices.data)
				}
			}
			break
		}
	}
}
func scan() {
	locateGame()
	if time.Since(lastScan) < 500*time.Millisecond || !busy.CompareAndSwap(false, true) {
		return
	}
	rect := display()
	lastScan = time.Now()
	go func() {
		f := frame{}
		if !rect.Empty() {
			img, err := screenshot.CaptureRect(rect)
			if err == nil {
				buf := new(bytes.Buffer)
				if jpeg.Encode(buf, img, &jpeg.Options{Quality: 91}) == nil {
					f.JPG = base64.StdEncoding.EncodeToString(buf.Bytes())
				}
			}
		}
		shots <- f
		win.PostMessage(primary.hwnd, frameMsg, 0, 0)
	}()
}
func schedule() {
	if win.GetForegroundWindow() == primary.hwnd {
		win.ShowWindow(primary.hwnd, win.SW_MINIMIZE)
		win.SetTimer(primary.hwnd, 1, 450, 0)
	} else {
		scan()
	}
}
func temporary(text string) {
	choices.update(&panel{Content: "<div class=\"choices\"><article><strong>" + text + "</strong></article></div>", W: 486, H: 74})
	win.SetTimer(primary.hwnd, 3, 4200, 0)
}
func loadSettings() {
	raw, err := os.ReadFile(filepath.Join(folder, "settings.json"))
	if err == nil && len(raw) < 65536 && json.Unmarshal(raw, &preferences) == nil {
		state = raw
	}
	if preferences.Monitor < -1 || preferences.Monitor >= screenshot.NumActiveDisplays() {
		preferences.Monitor = -1
	}
}
func keyPrefix() string {
	if preferences.Control == 1 {
		return "Ctrl + Alt + "
	}
	return "Alt + "
}

const moveHotkey = 7

var moveRequested bool

func bindMove(active bool) {
	if active == moveRequested {
		return
	}
	moveRequested = active
	user.NewProc("UnregisterHotKey").Call(uintptr(primary.hwnd), moveHotkey)
	if !active {
		return
	}
	for i, label := range []string{"Alt + Caps Lock", "Ctrl + Alt + Caps Lock"} {
		ok, _, _ := registerKey.Call(uintptr(primary.hwnd), moveHotkey, 0x4001+uintptr(i*2), win.VK_CAPITAL)
		if ok != 0 {
			primary.send("moveKey", label)
			return
		}
	}
	primary.send("moveKey", "")
	primary.send("notice", local("Клавиши перемещения заняты. Откройте настройки.", "Move shortcuts are in use. Open Settings."))
}
func bindKeys() {
	keyErrors = nil
	modifier := uintptr(0x4001) // MOD_NOREPEAT | MOD_ALT
	if preferences.Control == 1 {
		modifier |= 2
	}
	for i, k := range keys {
		if k == 'R' {
			continue
		}
		user.NewProc("UnregisterHotKey").Call(uintptr(primary.hwnd), uintptr(i+1))
		r, _, _ := registerKey.Call(uintptr(primary.hwnd), uintptr(i+1), modifier, uintptr(k))
		if r == 0 {
			keyErrors = append(keyErrors, keyPrefix()+string(k))
		}
	}
}
func saveSettings(raw json.RawMessage) {
	var p prefs
	if len(raw) > 65536 || json.Unmarshal(raw, &p) != nil || p.Monitor < -1 || p.Monitor >= screenshot.NumActiveDisplays() {
		return
	}
	state = raw
	changed := p.Control != preferences.Control
	preferences = p
	setTitle()
	if changed {
		bindKeys()
		primary.send("keys", keyErrors)
	}
	file := filepath.Join(folder, "settings.json")
	if os.WriteFile(file+".tmp", raw, 0600) != nil || os.Rename(file+".tmp", file) != nil {
		primary.send("notice", local("Не удалось сохранить настройки", "Could not save settings"))
	}
}

type observation struct {
	generation uint64
	data       live.Result
}

var observations = make(chan observation, 4)
var watchCancel context.CancelFunc
var watchID uint64

func watch(enabled bool, monitor int) {
	if watchCancel != nil {
		watchCancel()
		watchCancel = nil
	}
	watchID++
	if !enabled {
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	watchCancel = cancel
	id, hwnd := watchID, primary.hwnd
	go live.Watch(ctx, monitor, func(r live.Result) bool {
		select {
		case <-ctx.Done():
			return false
		case observations <- observation{id, r}:
			win.PostMessage(hwnd, win.WM_APP+78, 0, 0)
			return true
		}
	})
}
func accept(raw string) {
	var m message
	if len(raw) > 600000 || json.Unmarshal([]byte(raw), &m) != nil {
		return
	}
	switch m.Type {
	case "startupFailure":
		win.PostMessage(primary.hwnd, win.WM_APP+77, 0, 0)
	case "ready":
		win.KillTimer(primary.hwnd, 5)
		if !primary.ready {
			log.Print("Main UI rendered")
			win.PostMessage(primary.hwnd, win.WM_APP+76, 0, 0)
		}
		primary.ready = true
		setTitle()
		screens := []string{}
		for i := 0; i < screenshot.NumActiveDisplays(); i++ {
			r := screenshot.GetDisplayBounds(i)
			screens = append(screens, fmt.Sprintf("Экран %d · %d × %d", i+1, r.Dx(), r.Dy()))
		}
		primary.send("boot", map[string]any{"monitors": screens, "state": state, "errors": keyErrors})
	case "watch":
		watch(m.Enabled, m.Monitor)
	case "save":
		saveSettings(m.State)

	case "source":
		fetchPublic(m.ID, m.Page)
	case "panels":
		if m.Augment != nil || augment.data != nil {
			augment.update(m.Augment)
		}
		if m.Special2 != nil || special2.data != nil {
			special2.update(m.Special2)
		}
		if m.Special != nil || special.data != nil {
			special.update(m.Special)
		}
		bindMove(m.Items != nil || m.Picks != nil || m.Tracker != nil)
		if m.Tracker != nil || tracker.data != nil {
			tracker.update(m.Tracker)
		}
		if m.Items != nil || shopping.data != nil {
			shopping.update(m.Items)
		}
		if m.Picks != nil || choices.data != nil {
			if m.Picks != nil {
				win.KillTimer(primary.hwnd, 3)
				win.KillTimer(primary.hwnd, 4)
				if !m.Picks.Live && m.Picks.Edit == "" {
					win.SetTimer(primary.hwnd, 4, 16000, 0)
				}
			}
			choices.update(m.Picks)
		}
	case "error":
		// Display on the game monitor even when the main window is minimized.
		win.PostMessage(primary.hwnd, win.WM_APP+75, 0, 0)
	}
}
func callback(hwnd win.HWND, msg uint32, w, l uintptr) uintptr {
	v := windowsByID[hwnd]
	if v == nil {
		return win.DefWindowProc(hwnd, msg, w, l)
	}
	switch msg {
	case win.WM_SIZE:
		if v.browser != nil {
			v.browser.Resize()
		}
	case win.WM_MOVE:
		if v.ready {
			_ = v.browser.NotifyParentWindowPositionChanged()
		}
	case win.WM_MOUSEACTIVATE:
		if v != &primary {
			return 3
		} // MA_NOACTIVATE
	case win.WM_SETFOCUS:
		if v == &primary && v.ready {
			v.browser.Focus()
		}
	case win.WM_CLOSE:
		if v == &primary {
			win.DestroyWindow(hwnd)
		} else {
			win.ShowWindow(hwnd, win.SW_HIDE)
		}
		return 0
	case win.WM_DESTROY:
		if v == &primary {
			watch(false, -1)
			win.PostQuitMessage(0)
		}
		return 0
	case win.WM_HOTKEY:
		switch w {
		case moveHotkey:
			primary.send("arrange", nil)

		case 2:
			locateGame()
			primary.send("toggle", nil)
		case 3:
			choices.update(nil)
			primary.send("clear", nil)
		case 5:
			locateGame()
			primary.send("tracker", nil)
		case 6:
			primary.send("nextRelics", nil)
		case 4:
			if win.IsIconic(primary.hwnd) {
				win.ShowWindow(primary.hwnd, win.SW_RESTORE)
			}
			win.SetForegroundWindow(primary.hwnd)
		}
		return 0
	case win.WM_TIMER:
		switch w {
		case 1:
			win.KillTimer(hwnd, 1)
			scan()
		case 3:
			win.KillTimer(hwnd, 3)
			choices.update(nil)
		case 5:
			win.KillTimer(hwnd, 5)
			if !primary.ready {
				offerFallback("Интерфейс WebView2 не ответил за 15 секунд.")
			}
		case 4:
			win.KillTimer(hwnd, 4)
			choices.update(nil)
			bindMove(shopping.data != nil || tracker.data != nil)
			primary.send("dismiss", nil)
		}
		return 0
	case win.WM_APP + 76:
		// Never run the WebView2 controller's nested message loop from inside
		// a WebMessageReceived callback. Let the main document finish first.
		if shopping.hwnd == 0 {
			create(&shopping)
			create(&choices)
			create(&tracker)
			create(&augment)
			create(&special)
			create(&special2)
		}
		return 0
	case win.WM_APP + 79:
		select {
		case data := <-siteReplies:
			primary.send("source", data)
		default:
		}
		return 0
	case win.WM_APP + 78:
		select {
		case observed := <-observations:
			if observed.generation == watchID {
				if observed.data.Active {
					gameScreen = observed.data.Monitor
				}
				primary.send("live", observed.data)
			}
		default:
		}
		return 0
	case win.WM_APP + 77:
		offerFallback("Не удалось загрузить интерфейс WebView2.")
		return 0
	case frameMsg:
		select {
		case shot := <-shots:
			busy.Store(false)
			if shot.JPG != "" {
				primary.send("shot", shot)
			} else if !shot.Auto {
				temporary(local("Не удалось снять экран. Проверьте выбранный монитор.", "Could not capture the selected display."))
			}
		default:
		}
		return 0
	case win.WM_APP + 75:
		temporary(local("Не удалось сравнить. "+keyPrefix()+"W — своя сборка.", "Could not compare. "+keyPrefix()+"W — custom build."))
		return 0
	}
	return win.DefWindowProc(hwnd, msg, w, l)
}
func create(v *view) {
	inst := win.GetModuleHandle(nil)
	ex, style := uint32(0), uint32(win.WS_OVERLAPPEDWINDOW)
	var area win.RECT
	if !win.SystemParametersInfo(0x0030 /* SPI_GETWORKAREA */, 0, unsafe.Pointer(&area), 0) {
		area.Right = win.GetSystemMetrics(0)
		area.Bottom = win.GetSystemMetrics(1)
	}
	mw, mh := area.Right-area.Left, area.Bottom-area.Top
	dpi := uintptr(96)
	getDPI := user.NewProc("GetDpiForSystem")
	if getDPI.Find() == nil {
		dpi, _, _ = getDPI.Call()
	}
	width, height := min(mw, 1160*int32(dpi)/96), min(mh, 895*int32(dpi)/96)
	if v != &primary {
		ex = win.WS_EX_TOOLWINDOW | win.WS_EX_NOACTIVATE | win.WS_EX_TOPMOST | win.WS_EX_LAYERED | win.WS_EX_TRANSPARENT
		style = win.WS_POPUP
		width = 340
		height = 103
	}
	hwnd := win.CreateWindowEx(ex, className, wide("Балаган 1.0 · Dota 2"), style, area.Left+(mw-width)/2, area.Top+(mh-height)/2, width, height, 0, 0, inst, nil)
	if hwnd == 0 {
		fatal("Не удалось создать окно.")
	}
	v.hwnd = hwnd
	windowsByID[hwnd] = v
	if v != &primary {
		setAlpha.Call(uintptr(hwnd), 0, 247, 2)
	}
	browser := edge.NewChromium()
	browser.DataPath = webProfile
	if v != &primary {
		browser.MessageCallback = func(msg string) {
			if strings.HasPrefix(msg, "drag-") {
				v.move(msg)
				return
			}
			if msg == "ready" {
				v.ready = true
				v.sent = nil
				v.update(v.data)
			}
		}
	} else {
		browser.MessageCallback = accept
		win.SetTimer(hwnd, 5, 15000, 0)
	}
	if !browser.Embed(uintptr(hwnd)) {
		if v == &primary {
			offerFallback("Не удалось запустить Microsoft Edge WebView2. Установите WebView2 Runtime или используйте полную версию.")
			os.Exit(1)
		}
		primary.send("notice", "Не удалось создать мини-окно. Попробуйте полную версию.")
		return
	}
	v.browser = browser
	if c := browser.GetController().GetICoreWebView2Controller2(); c != nil {
		_ = c.PutDefaultBackgroundColor(edge.COREWEBVIEW2_COLOR{A: 255, R: 16, G: 16, B: 25})
	}
	browser.Resize()
	if settings, err := browser.GetSettings(); err == nil {
		_ = settings.PutAreDefaultContextMenusEnabled(false)
		_ = settings.PutAreDevToolsEnabled(false)
	}
	if v != &primary {
		panelPage, err := assets.ReadFile("bundle/panel.html")
		if err != nil {
			fatal("Не найден интерфейс панели.")
		}
		browser.NavigateToString(string(panelPage))
	}
}

func offerFallback(reason string) {
	if fallbackShown {
		return
	}
	fallbackShown = true
	log.Print(reason)
	if win.MessageBox(primary.hwnd, wide(reason+"\nОткрыть ручную версию без оверлеев в обычном браузере?"), wide("Балаган 1.0"), win.MB_YESNO|win.MB_ICONWARNING) == win.IDYES {
		win.ShellExecute(0, wide("open"), wide(localUI), nil, nil, win.SW_SHOW)
	}
}

// Use a complete, versioned local document. In particular, assets and
// startup scripts must be available even when loopback HTTP is blocked.
func extractUI(dir string) (string, error) {
	packed, err := assets.ReadFile("bundle/app.html.gz")
	if err != nil {
		return "", err
	}
	gz, err := gzip.NewReader(bytes.NewReader(packed))
	if err != nil {
		return "", err
	}
	defer gz.Close()
	data, err := io.ReadAll(gz)
	if err != nil {
		return "", err
	}
	path := filepath.Join(dir, fmt.Sprintf("Balagan-%x.html", sha256.Sum256(data)))
	if old, err := os.ReadFile(path); err == nil && bytes.Equal(data, old) {
		return path, nil
	}
	f, err := os.CreateTemp(dir, "ui-*.tmp")
	if err != nil {
		return "", err
	}
	defer os.Remove(f.Name())
	_, writeErr := f.Write(data)
	closeErr := f.Close()
	if writeErr != nil {
		return "", writeErr
	}
	if closeErr != nil {
		return "", closeErr
	}
	if err := os.Rename(f.Name(), path); err != nil {
		return "", err
	}
	return path, nil
}
func main() {
	_ = windows.SetDefaultDllDirectories(windows.LOAD_LIBRARY_SEARCH_SYSTEM32)
	aware := user.NewProc("SetProcessDpiAwarenessContext")
	if aware.Find() == nil {
		aware.Call(^uintptr(3))
	}
	dir, err := os.UserConfigDir()
	if err != nil {
		fatal("Не найдена папка AppData.")
	}
	folder = filepath.Join(dir, "BalaganHelper")
	if os.MkdirAll(folder, 0700) != nil {
		fatal("Нет доступа к папке настроек.")
	}
	loadSettings()
	local, err := os.UserCacheDir()
	if err != nil {
		local = dir
	}
	local = filepath.Join(local, "BalaganHelper", "v1.0")
	if os.MkdirAll(local, 0700) != nil {
		fatal("Нет доступа к папке интерфейса.")
	}
	if f, err := os.Create(filepath.Join(folder, "startup.log")); err == nil {
		log.SetOutput(f)
		defer f.Close()
	}
	log.Print("Balagan 1.0 starting")
	localUI, err = extractUI(local)
	if err != nil {
		fatal("Не удалось распаковать интерфейс. " + err.Error())
	}
	endpoint = (&url.URL{Scheme: "file", Path: "/" + filepath.ToSlash(localUI)}).String()
	webProfile = filepath.Join(local, "WebView2")
	// These settings affect only the embedded renderer in this process.
	os.Setenv("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", strings.TrimSpace(os.Getenv("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS")+" --disable-gpu"))
	os.Setenv("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "FF101019")
	wc := win.WNDCLASSEX{HInstance: win.GetModuleHandle(nil), LpfnWndProc: windows.NewCallback(callback), LpszClassName: className, HCursor: win.LoadCursor(0, win.MAKEINTRESOURCE(32512))}
	wc.HIcon = win.LoadIcon(wc.HInstance, win.MAKEINTRESOURCE(1))
	wc.CbSize = uint32(unsafe.Sizeof(wc))
	if win.RegisterClassEx(&wc) == 0 {
		fatal("Не удалось зарегистрировать окно.")
	}
	create(&primary)
	log.Print("WebView2 created")
	bindKeys()

	win.ShowWindow(primary.hwnd, win.SW_SHOW)
	primary.browser.Resize()
	_ = primary.browser.Show()
	primary.browser.Navigate(endpoint)
	win.SetForegroundWindow(primary.hwnd)
	var msg win.MSG
	for win.GetMessage(&msg, 0, 0, 0) > 0 {
		win.TranslateMessage(&msg)
		win.DispatchMessage(&msg)
	}
}
