package live

import "math"

// Right-side offers can be round souvenirs instead of ordinary equipment.
// Scan both icon centres. Text wrapping shifts the entire stack vertically.
func limitedStack(g grid, side float64, gear string, gearY float64) []Hit {
	e, ok := g.lookup(regionKey{kind: limitedLane, x: side, size: 2}, g.regionBox(side+20, 310, side+120, 756))
	if ok {
		return e.hits
	}
	var hits []Hit
	if gear != "" {
		hits = append(hits, Hit{Name: gear, Y: gearY})
	}
	for len(hits) < 2 {
		lo, hi := 354., 560.
		if len(hits) > 0 {
			lo, hi = hits[0].Y+97, hits[0].Y+159
		}
		var best, upper Hit
		// Double offers use narrower tiles and move their centre left.
		for _, spec := range []struct {
			kind   int
			offset float64
			sizes  []float64
		}{
			{1, 63.5, []float64{43, 48, 52}},
			{0, 64.75, []float64{38, 41}},
			{0, 72.75, []float64{48}},
		} {
			kind, x, sizes := spec.kind, side+spec.offset, spec.sizes
			m := &masks[kind]
			var v vector
			for y := lo; y <= hi; y += 3 {
				for _, sz := range sizes {
					if !m.read(g, x, y, sz, &v) {
						continue
					}
					for i := range m.templates {
						t := &m.templates[i]
						score := dot(&v, &t.v, m.dim)
						if y <= 446 && score > upper.Fit {
							upper = Hit{X: x, Y: y, Size: sz, Square: kind == 1, Fit: score}
						}
						if score > best.Fit {
							best = Hit{X: x, Y: y, Size: sz, Square: kind == 1, Fit: score}
						}
					}
				}
			}
		}
		if len(hits) == 0 && best.Y-upper.Y >= 94 && upper.Fit > .61 {
			k := 0
			if upper.Square {
				k = 1
			}
			if name, _ := matchSlot(g, k, upper.X, upper.Y, upper.Size); name != "" {
				best = upper
			}
		}
		if best.Fit < .61 {
			break
		}
		kind := 0
		if best.Square {
			kind = 1
		}
		for _, dx := range []float64{0, -2, 2} {
			name, score := matchSlot(g, kind, best.X+dx, best.Y, best.Size)
			if name != "" && score >= math.Max(.795, best.Fit-.02) {
				best.Name = name
				break
			}
		}
		if best.Name == "" {
			break
		}
		hits = append(hits, best)
	}
	if e != nil {
		e.hits = hits
	}
	return hits
}
