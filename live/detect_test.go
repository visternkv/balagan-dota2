package live

import (
	"encoding/json"
	"flag"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

var frames = flag.String("frames", "", "Directory containing test cases")

func TestTemplates(t *testing.T) {
	for i, n := range []int{185, 184, 174} {
		if len(groups[i].templates) != n {
			t.Fatal("template count", i)
		}
	}
}
func TestFrames(t *testing.T) {
	if *frames == "" {
		t.Skip("Use python3 tests/frames.py")
	}
	data, err := os.ReadFile(filepath.Join(*frames, "cases.json"))
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Columns              int
		Hero, Extra, Augment string
		Inv, Options, Slots  []string
		Layout               string
		Parts, Done          [][]string
	}
	if err = json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	d := Detector{}
	for i, c := range cases {
		f, err := os.Open(filepath.Join(*frames, fmt.Sprintf("%d.jpg", i)))
		if err != nil {
			t.Fatal(err)
		}
		img, err := jpeg.Decode(f)
		f.Close()
		if err != nil {
			t.Fatal(err)
		}
		rgba := image.NewRGBA(img.Bounds())
		draw.Draw(rgba, rgba.Bounds(), img, image.Point{}, draw.Src)
		start := time.Now()
		result := d.Detect(rgba)
		raw, err := json.Marshal(result)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(filepath.Join(*frames, fmt.Sprintf("%d.json", i)), raw, 0600); err != nil {
			t.Fatal(err)
		}
		var opts []string
		for _, hit := range result.Offers {
			opts = append(opts, hit.Name)
		}
		t.Log(i, rgba.Bounds().Max, time.Since(start), result.Hero, result.Inventory, opts)
		if c.Layout != "" {
			auto := d.Observe(rgba)
			if !auto.Event || auto.Layout != c.Layout || len(auto.Offers) != len(c.Options) {
				t.Error("Automatic event detection", i, auto.Event, auto.Layout, len(auto.Offers))
			}
			if c.Extra == "Falcon Blade" && (auto.Limited != [2]string{"Falcon Blade", "Bracer"} || auto.LimitedBoxes[0] == nil || auto.LimitedBoxes[1] == nil || auto.LimitedBoxes[0].X < .8 || auto.LimitedBoxes[1].Y <= auto.LimitedBoxes[0].Y) {
				t.Error("pair", i, auto.Limited)
			}
			if c.Augment == "mars_arena_of_blood" && (auto.Limited != [2]string{"Rizzrak's Saw", "Circlet of the Omniscience"} || auto.LimitedBoxes[0] == nil || auto.LimitedBoxes[1] == nil || auto.LimitedBoxes[1].Y <= auto.LimitedBoxes[0].Y) {
				t.Error("stack", i, auto.Limited)
			}
			if auto.Augment != c.Augment || (auto.AugmentBox != nil) != (c.Augment != "") || (auto.ExtraBox != nil) != (c.Extra != "") {
				t.Error("side badges", i, auto.Augment, "want", c.Augment)
			}
			if c.Columns != 0 && result.Columns != c.Columns {
				t.Error("wrong number of columns", result.Columns)
			}
			if result.Extra != c.Extra {
				t.Error("limited offer", result.Extra)
			}
			if result.Layout != c.Layout || result.Row == nil || !slices.Equal(result.Slots, c.Slots) || !slices.Equal(opts, c.Options) {
				t.Error("Unexpected layout, order or slots", string(raw))
			}
			for _, hit := range result.Offers {
				if hit.Slot < 1 || hit.Slot > len(c.Parts) || !slices.Equal(c.Parts[hit.Slot-1], hit.Parts) || len(c.Done) > 0 && !slices.Equal(c.Done[hit.Slot-1], hit.Done) {
					t.Error("unexpected parts", hit.Name, hit.Parts, "checked:", hit.Done)
				}
			}
		}
		slices.Sort(opts)
		slices.Sort(c.Options)
		slices.Sort(result.Inventory)
		slices.Sort(c.Inv)
		if !slices.Equal(c.Options, opts) || !slices.Equal(c.Inv, result.Inventory) || c.Hero != result.Hero {
			t.Error("expected", c.Hero, c.Inv, c.Options)
		}
	}
}

func TestWindowOnSecondaryMonitor(t *testing.T) {
	b := Box{.25, .10, .50, .04}
	b.toDisplay(image.Rect(-1728, 108, -192, 972), image.Rect(-1920, 0, 0, 1080))
	if b != (Box{.3, .18, .4, .032}) {
		t.Fatal(b)
	}
}

// Exercise every rectangular template against all its competitors. In
// particular, two keys pointing at the same icon must fail this test rather
// than silently making both entries unrecognizable in a release.
func TestCatalogSlots(t *testing.T) {
	initMasks.Do(buildMasks)
	for index, item := range groups[0].templates {
		img := image.NewRGBA(image.Rect(0, 0, 80, 60))
		for y := 0; y < 48; y++ {
			for x := 0; x < 66; x++ {
				src := item.fine[3*(y/2*33+x/2):]
				p := img.Pix[(y+6)*img.Stride+4*(x+7):]
				for c := 0; c < 3; c++ {
					p[c] = src[c] / 2
				}
				p[3] = 255
			}
		}
		g := grid{img: img, scale: 1}
		for _, kind := range []int{0, inventory, cooldown} {
			want := item.name
			if kind != 0 && index >= len(groups[0].templates)-2 {
				want = []string{"treads-agi", "treads-int"}[index-len(groups[0].templates)+2]
			}
			if got, score := matchSlot(g, kind, 40, 30, 48); got != want {
				t.Errorf("mask %d, want %s got %q (%.4f)", kind, want, got, score)
			}
		}
	}
}

// The same ability, inventory and aligned end-of-run items may occur outside
// the event. Only the event decorations plus the lower HUD enable combat mode.
func TestEventTransitions(t *testing.T) {
	img := image.NewRGBA(image.Rect(0, 0, 2048, 1152))
	d := Detector{}
	verify := func(yes bool) {
		t.Helper()
		r := d.Observe(img)
		if r.Event != yes || r.Row != nil || len(r.Offers) > 0 || r.AugmentBox != nil || r.ExtraBox != nil {
			t.Fatalf("event want %v, got %+v", yes, r)
		}
	}
	paint := func(box image.Rectangle, c color.RGBA) {
		draw.Draw(img, box, image.NewUniform(c), image.Point{}, draw.Src)
	}
	item := func(i, x, y int) {
		for v := 0; v < 48; v++ {
			for u := 0; u < 66; u++ {
				rgb := groups[0].templates[i].fine[3*(v/2*33+u/2):]
				img.SetRGBA(x-33+u, y-24+v, color.RGBA{rgb[0], rgb[1], rgb[2], 255})
			}
		}
	}
	verify(false)
	item(1, 1215, 1030)
	item(2, 1285, 1030)
	for i := 0; i < 4; i++ {
		item(i, 450+300*i, 459)
	}
	verify(false)
	paint(image.Rect(13, 63, 40, 92), color.RGBA{132, 21, 30, 255})
	paint(image.Rect(180, 6, 430, 12), color.RGBA{68, 208, 30, 255})
	verify(true)
	paint(image.Rect(0, 0, 650, 96), color.RGBA{})
	verify(false)
	paint(image.Rect(946, 15, 1100, 56), color.RGBA{81, 14, 28, 255})
	paint(image.Rect(982, 28, 1056, 36), color.RGBA{255, 230, 198, 255})
	paint(image.Rect(969, 79, 1078, 84), color.RGBA{205, 170, 110, 255})
	verify(true)
	paint(image.Rect(0, 927, 2048, 1152), color.RGBA{})
	verify(false)
}

// Check all ability keys in the local catalog. Identical art can represent
// different states of one ability. Only the parent can be upgraded.
func TestAugmentIDs(t *testing.T) {
	initMasks.Do(buildMasks)
	img := image.NewRGBA(image.Rect(0, 0, 140, 300))
	g := grid{img: img, scale: 1}
	matched := 0
	for _, spell := range groups[2].templates {
		for v := 0; v < 48; v++ {
			for u := 0; u < 48; u++ {
				rgb := spell.fine[3*(v/2*24+u/2):]
				img.SetRGBA(46+u, 174+v, color.RGBA{rgb[0], rgb[1], rgb[2], 255})
			}
		}
		got := readAugment(g, 70.75)
		if got == augmentID(spell.spell) {
			matched++
		} else if got != "" {
			t.Errorf("want %s, got %s", spell.spell, got)
		} else {
			t.Log("abstained", spell.spell)
		}
	}
	t.Log("recognised", matched, "out of", len(groups[2].templates))
	if matched != len(groups[2].templates) {
		t.Fatal("unexpected loss of ability icons")
	}
}
