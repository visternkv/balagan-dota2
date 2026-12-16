package live

import (
	"image"
	"image/draw"
	"image/jpeg"
	"os"
	"path/filepath"
	"testing"
)

func sampleFrame(b testing.TB, file string) *image.RGBA {
	b.Helper()
	f, err := os.Open(filepath.Join(*frames, file+".jpg"))
	if err != nil {
		b.Fatal(err)
	}
	defer f.Close()
	img, err := jpeg.Decode(f)
	if err != nil {
		b.Fatal(err)
	}
	out := image.NewRGBA(img.Bounds())
	draw.Draw(out, out.Bounds(), img, image.Point{}, draw.Src)
	return out
}

// Supply the generated directory from tests/layout.py with -args -frames DIR.
// Decode outside the timer. Measure both a settled shop and changing offers.
func BenchmarkObserve(b *testing.B) {
	if *frames == "" {
		b.Skip("supply -frames DIR")
	}
	for _, s := range []struct {
		name string
		ids  []string
	}{
		{"Shop3", []string{"2"}}, {"Shop4", []string{"20"}}, {"Souvenirs", []string{"0"}},
		{"Custom4", []string{"24"}}, {"Changing", []string{"2", "18", "25", "17"}},
	} {
		b.Run(s.name, func(b *testing.B) {
			var all []*image.RGBA
			for _, id := range s.ids {
				all = append(all, sampleFrame(b, id))
			}
			d := Detector{}
			for _, frame := range all {
				if r := d.Observe(frame); !r.Event || r.Row == nil {
					b.Fatal("row missing")
				}
			}
			b.ReportAllocs()
			b.ResetTimer()
			for i := 0; i < b.N; i++ {
				if r := d.Observe(all[i%len(all)]); !r.Event || r.Row == nil {
					b.Fatal("row missing")
				}
			}
		})
	}
}
