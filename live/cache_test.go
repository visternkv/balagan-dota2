package live

import (
	"image"
	"image/draw"
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestObservationReuse(t *testing.T) {
	if *frames == "" {
		t.Skip("supply layout fixtures")
	}
	if _, err := os.Stat(filepath.Join(*frames, "25.jpg")); os.IsNotExist(err) {
		t.Skip("requires tests/layout.py")
	}
	var d Detector
	check := func(img *image.RGBA, stage string) Result {
		t.Helper()
		want := (&Detector{}).Observe(img)
		got := d.Observe(img)
		if !reflect.DeepEqual(got, want) {
			t.Fatalf("%s: stale result %+v, want %+v", stage, got, want)
		}
		// The caller can transform coordinates or modify a result without
		// modifying subsequent observations of the same client area.
		if got.Row != nil {
			got.Row.X = 10
		}
		if len(got.Slots) > 0 {
			got.Slots[0] = "changed"
		}
		for _, o := range got.Offers {
			if len(o.Parts) > 0 {
				o.Parts[0] = "changed"
			}
		}
		if again := d.Observe(img); !reflect.DeepEqual(again, want) {
			t.Fatalf("%s: caller changed cached result %+v, want %+v", stage, again, want)
		}
		return want
	}
	for _, id := range []string{"2", "18", "25", "17", "20", "24", "0", "2"} {
		img := sampleFrame(t, id)
		check(img, id)
		if id == "24" && len(d.sum) > img.Rect.Dx()*img.Rect.Dy()/3 {
			t.Fatal("full frame integral allocated for a shop strip")
		}
	}
	img := sampleFrame(t, "2")
	g := eventGrids(img)[0]
	erase := func(x, y, x1, y1 float64) Result {
		draw.Draw(img, g.regionBox(x, y, x1, y1), image.Black, image.Point{}, draw.Src)
		return check(img, "modified shop")
	}
	if r := erase(1570, 150, 1690, 270); r.Augment != "" || r.Row == nil {
		t.Fatal("augment still visible or lost row")
	}
	if r := erase(1360, 320, 1470, 600); r.Extra != "" || r.Row == nil {
		t.Fatal("special offer still visible or lost row")
	}
	if r := erase(390, 295, 485, 905); r.Row == nil || len(r.Offers[0].Parts) > 0 {
		t.Fatal("component list still visible or lost row")
	}
	if r := erase(1172, 999, 1394, 1115); len(r.Inventory) != 0 || r.Row == nil {
		t.Fatal("inventory still visible or lost row")
	}
	if r := check(image.NewRGBA(img.Bounds()), "closed"); r.Row != nil || r.Event {
		t.Fatal("retained shop after exit")
	}
}

func TestInventoryTooltip(t *testing.T) {
	if *frames == "" {
		t.Skip("use layout fixtures")
	}
	if _, err := os.Stat(filepath.Join(*frames, "25.jpg")); os.IsNotExist(err) {
		t.Skip("requires tests/layout.py")
	}
	img := sampleFrame(t, "0")
	var d Detector
	if d.Observe(img).Layout != "souvenir" {
		t.Fatal("expected choice")
	}
	// Keep real icon pixels but remove the actual cards, as in a tooltip.
	for _, x := range []int{857, 1195, 1533} {
		draw.Draw(img, image.Rect(x-160, 425, x+160, 787), image.Black, image.Point{}, draw.Src)
	}
	if d.Observe(img).Row != nil {
		t.Fatal("icons without cards triggered a panel")
	}
	img = sampleFrame(t, "0")
	for _, x := range []int{1195, 1533} {
		draw.Draw(img, image.Rect(x-40, 342, x+40, 422), img, image.Pt(817, 342), draw.Src)
	}
	if d.Observe(img).Row != nil {
		t.Fatal("duplicate tooltip slots triggered a panel")
	}
}
