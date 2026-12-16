//go:build windows

package main

import (
	"github.com/lxn/win"
	"io"
	"net/http"
	"net/http/cookiejar"
	"regexp"

	"time"
	"unsafe"
)

func local(ru, en string) string {
	if preferences.Lang == "en" {
		return en
	}
	return ru
}
func setTitle() {
	user.NewProc("SetWindowTextW").Call(uintptr(primary.hwnd), uintptr(unsafe.Pointer(wide(local("Балаган 1.0 · Dota 2", "Balagan 1.0 · Dota 2")))))
}

type siteResult struct {
	ID   int    `json:"id"`
	HTML string `json:"html"`
}

var siteReplies = make(chan siteResult, 2)
var valvePage = regexp.MustCompile(`^valve/(english|russian)/([0-9]{1,6})$`)
var allowedPage = regexp.MustCompile(`^(relikvii|geroi(/[a-z0-9-]{1,48})?)$`)
var siteClient = func() *http.Client {
	jar, _ := cookiejar.New(nil)
	return &http.Client{Jar: jar, Timeout: 16 * time.Second, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) > 5 || req.URL.Scheme != "https" || len(via) == 0 || req.URL.Host != via[0].URL.Host {
			return http.ErrUseLastResponse
		}
		return nil
	}}
}()

func fetchPublic(id int, page string) {
	u := map[string]string{"shum": "https://shumworld.com/dota/", "svit": "https://sweetdotahub.com/balagan/", "steam": "https://steamcommunity.com/sharedfiles/filedetails/?id=3855898861"}[page]
	if allowedPage.MatchString(page) {
		u = "https://battlepass.ru/dota2/temnyy-karnaval/balagan-bezumiya/" + page
	}
	if m := valvePage.FindStringSubmatch(page); m != nil {
		u = "https://www.dota2.com/datafeed/itemdata?language=" + m[1] + "&item_id=" + m[2]
	}
	if u == "" {
		return
	}
	hwnd := primary.hwnd
	go func() {
		res := siteResult{ID: id}
		defer func() { siteReplies <- res; win.PostMessage(hwnd, win.WM_APP+79, 0, 0) }()

		r, err := siteClient.Get(u)
		if err != nil {
			return
		}
		defer r.Body.Close()
		if r.StatusCode != 200 {
			return
		}
		body, err := io.ReadAll(io.LimitReader(r.Body, 3200001))
		if err == nil && len(body) <= 3200000 {
			res.HTML = string(body)
		}
	}()
}
