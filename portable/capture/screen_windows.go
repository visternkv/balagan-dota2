//go:build windows

// One manual capture, monitor enumeration, or an app-scoped watcher.
// No background service. The program only writes to its parent's pipe.
package main

import (
	"carnival/live"
	"context"
	"encoding/json"
	"image"
	"image/jpeg"
	"io"
	"os"
	"strconv"

	"github.com/kbinani/screenshot"
	"github.com/lxn/win"
	"golang.org/x/sys/windows"
)

func main() {
	if len(os.Args) < 2 {
		return
	}
	user := windows.NewLazySystemDLL("user32.dll")
	aware := user.NewProc("SetProcessDpiAwarenessContext")
	if aware.Find() == nil {
		aware.Call(^uintptr(3))
	}
	if os.Args[1] == "watch" && len(os.Args) == 3 {
		monitor, err := strconv.Atoi(os.Args[2])
		if err != nil {
			return
		}
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()
		// Exit even if the parent closes unexpectedly while the game is inactive.
		go func() { _, _ = io.Copy(io.Discard, os.Stdin); cancel() }()
		enc := json.NewEncoder(os.Stdout)
		live.Watch(ctx, monitor, func(r live.Result) bool { return enc.Encode(r) == nil })
		return
	}
	hwnd := live.Foreground()
	dota := hwnd != 0
	command := os.Args[1]
	var rect win.RECT
	win.GetWindowRect(hwnd, &rect)
	center := image.Pt(int(rect.Left+rect.Right)/2, int(rect.Top+rect.Bottom)/2)
	monitors := []image.Rectangle{}
	active := -1
	for i := 0; i < screenshot.NumActiveDisplays(); i++ {
		r := screenshot.GetDisplayBounds(i)
		if dota && center.In(r) {
			active = i
		}
		monitors = append(monitors, r)
	}
	if command == "displays" {
		json.NewEncoder(os.Stdout).Encode(map[string]any{"monitors": monitors, "game": active})
		return
	}
	if len(os.Args) != 4 || command != "scan" {
		return
	}
	selected, _ := strconv.Atoi(os.Args[2])
	if selected < 0 {
		selected = active
		if selected < 0 {
			selected, _ = strconv.Atoi(os.Args[3])
		}
	}
	if selected < 0 || selected >= len(monitors) {
		selected = 0
	}
	if len(monitors) == 0 {
		os.Exit(1)
	}
	frame, err := screenshot.CaptureRect(monitors[selected])
	if err != nil {
		os.Exit(1)
	}
	os.Stdout.Write([]byte{byte(selected)})
	if jpeg.Encode(os.Stdout, frame, &jpeg.Options{Quality: 91}) != nil {
		os.Exit(1)
	}
}
