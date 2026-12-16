//go:build windows

package live

import (
	"context"
	"image"
	"strings"
	"time"
	"unsafe"

	"github.com/kbinani/screenshot"
	"github.com/lxn/win"
	"golang.org/x/sys/windows"
)

var titleProc = windows.NewLazySystemDLL("user32.dll").NewProc("GetWindowTextW")

// Limit automatic capture to the visible client rectangle on the game monitor.
// In particular, ignore browser tabs and file names starting with "Dota 2".
func Foreground() win.HWND {
	hwnd := win.GetForegroundWindow()
	if hwnd == 0 || win.IsIconic(hwnd) {
		return 0
	}
	var name [260]uint16
	titleProc.Call(uintptr(hwnd), uintptr(unsafe.Pointer(&name[0])), uintptr(len(name)))
	title := strings.ToLower(strings.TrimSpace(windows.UTF16ToString(name[:])))
	if title != "dota 2" && !strings.HasPrefix(title, "dota 2 -") && !strings.HasPrefix(title, "dota 2 (") && !strings.HasPrefix(title, "dota 2 [") {
		return 0
	}
	var class [100]uint16
	win.GetClassName(hwnd, &class[0], int(len(class)))
	c := strings.ToLower(windows.UTF16ToString(class[:]))
	if strings.Contains(c, "chrome_") || strings.Contains(c, "mozilla") || strings.Contains(c, "cabinetw") || strings.Contains(c, "applicationframewindow") {
		return 0
	}
	return hwnd
}
func locate(requested int) (win.HWND, int, image.Rectangle) {
	hwnd := Foreground()
	if hwnd != 0 {
		var r win.RECT
		var origin win.POINT
		if win.GetClientRect(hwnd, &r) && win.ClientToScreen(hwnd, &origin) {
			client := image.Rect(0, 0, int(r.Right), int(r.Bottom)).Add(image.Pt(int(origin.X), int(origin.Y)))
			center := client.Min.Add(client.Size().Div(2))
			for i, n := 0, screenshot.NumActiveDisplays(); i < n; i++ {
				if requested >= 0 && i != requested {
					continue
				}
				screen := screenshot.GetDisplayBounds(i)
				visible := screen.Intersect(client)
				if center.In(screen) && visible.Dx() >= 540 && visible.Dy() >= 350 {
					return hwnd, i, visible
				}
			}
		}
	}
	return 0, -1, image.Rectangle{}
}

// Watch is owned by the app. There is at most one capture/analysis in flight.
// Foreground alone is not evidence of a running event.
func Watch(ctx context.Context, screen int, emit func(Result) bool) {
	d := Detector{}
	last := -1
	timer := time.NewTimer(0)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
		}
		started := time.Now()
		window, index, bounds := locate(screen)
		if index != last {
			last = index
			if !emit(Result{Active: index >= 0, Monitor: index}) {
				return
			}
		}
		if window == 0 {
			d = Detector{}
			timer.Reset(220 * time.Millisecond)
			continue
		}
		img, err := screenshot.CaptureRect(bounds)
		var res Result
		if err != nil {
			res = Result{Active: true, Failed: true}
		} else if ctx.Err() == nil && win.GetForegroundWindow() == window {
			res = d.Observe(img)
			if res.Row != nil {
				screenBounds := screenshot.GetDisplayBounds(index)
				res.Row.toDisplay(bounds, screenBounds)
				for _, box := range res.LimitedBoxes {
					if box != nil {
						box.toDisplay(bounds, screenBounds)
					}
				}
				if res.ExtraBox != nil {
					res.ExtraBox.toDisplay(bounds, screenBounds)
				}
				if res.AugmentBox != nil {
					res.AugmentBox.toDisplay(bounds, screenBounds)
				}
			}
		}
		if ctx.Err() != nil {
			return
		}
		if win.GetForegroundWindow() != window {
			res = Result{}
			index = -1
			last = -1
		}
		res.Monitor = index
		if !emit(res) {
			return
		}
		interval := 280 * time.Millisecond
		if res.Event {
			interval = 200 * time.Millisecond
		}
		if res.Row != nil {
			interval = 115 * time.Millisecond
		}
		timer.Reset(max(35*time.Millisecond, interval-time.Since(started)))
	}
}
