package live

import (
	"crypto/sha256"
	"image"
	"math"
	"slices"
)

// Cache only recognition results and digests, never the game's pixels. Each
// watch owns a detector, and moving a panel or losing focus can't reuse old
// screen coordinates. The cache lives in client space, before toDisplay.
type scanCache struct {
	size    image.Point
	entries map[regionKey]*recognition
}
type regionKey struct {
	kind              int
	scale, x, y, size float64
	product           string
}
type recognition struct {
	digest      [sha256.Size]byte
	name        string
	score       float64
	parts, done []string
	hits        []Hit
}

const (
	componentLane = 10 + iota
	limitedLane
	customLane
)

func (d *Detector) grids(img *image.RGBA) []grid {
	size := img.Rect.Size()
	if d.cache.size != size {
		d.cache = scanCache{size, make(map[regionKey]*recognition, 40)}
	}
	grids := eventGrids(img)
	for i := range grids {
		grids[i].cache = &d.cache
	}
	return grids
}

func (g grid) regionBox(x0, y0, x1, y1 float64) image.Rectangle {
	return image.Rect(int(math.Floor(g.x(x0)))-1, int(math.Floor(y0*g.scale))-1,
		int(math.Ceil(g.x(x1)))+1, int(math.Ceil(y1*g.scale))+1)
}

// Both positive and negative matches are invalidated on any change to the
// relevant pixels. Bound the map even when fallback icon centres jitter.
func (g grid) lookup(k regionKey, boxes ...image.Rectangle) (*recognition, bool) {
	if g.cache == nil {
		return nil, false
	}
	k.scale = g.scale
	h := sha256.New()
	for _, box := range boxes {
		box = box.Intersect(g.img.Rect)
		for y := box.Min.Y; y < box.Max.Y; y++ {
			start := y*g.img.Stride + box.Min.X*4
			h.Write(g.img.Pix[start : start+4*box.Dx()])
		}
	}
	var sum [sha256.Size]byte
	h.Sum(sum[:0])
	entries := g.cache.entries
	e := entries[k]
	if e != nil && e.digest == sum {
		return e, true
	}
	if e == nil {
		if len(entries) >= 96 {
			clear(entries)
		}
		e = &recognition{}
		entries[k] = e
	}
	*e = recognition{digest: sum}
	return e, false
}

func matchSlot(g grid, kind int, cx, cy, size float64) (string, float64) {
	if g.cache == nil {
		return matchUncached(g, kind, cx, cy, size)
	}
	// Covers all mask samples, including the 10% size and 8.5% shift searches.
	x, y := size*.8, size*.65
	e, ok := g.lookup(regionKey{kind: kind, x: cx, y: cy, size: size}, g.regionBox(cx-x, cy-y, cx+x, cy+y))
	if !ok {
		e.name, e.score = matchUncached(g, kind, cx, cy, size)
	}
	return e.name, e.score
}

func partsInColumn(g grid, hit *Hit, gap float64) {
	if g.cache == nil {
		scanParts(g, hit, gap)
		return
	}
	width := min(322.5, gap)
	cx := (hit.X-g.origin)/g.scale - width/2 + 62.75
	tick := cx + width - 106.5
	e, ok := g.lookup(regionKey{kind: componentLane, x: cx, size: gap, product: hit.Name},
		g.regionBox(cx-37, 298, cx+37, 903), g.regionBox(tick-15, 312, tick+15, 890))
	if ok {
		hit.Parts = slices.Clone(e.parts)
		hit.Done = slices.Clone(e.done)
		return
	}
	scanParts(g, hit, gap)
	e.parts, e.done = slices.Clone(hit.Parts), slices.Clone(hit.Done)
}

func sideOffers(g grid, side float64) (string, float64, string) {
	x := side + 72.75
	item, found := g.lookup(regionKey{kind: limitedLane, x: x}, g.regionBox(x-40, 320, x+40, 592))
	var extra, ability string
	var y float64
	if found {
		extra, y = item.name, item.score
	} else {
		// The entire lane is already covered, including any variable icon height.
		raw := g
		raw.cache = nil
		extra, y = limitedOffer(raw, x)
		if item != nil {
			item.name, item.score = extra, y
		}
	}
	x = side + 264
	spell, found := g.lookup(regionKey{kind: augment, x: x}, g.regionBox(x-34, 160, x+34, 270))
	if found {
		ability = spell.name
	} else {
		ability = readAugment(g, x)
		if spell != nil {
			spell.name = ability
		}
	}
	return extra, y, ability
}

func (d *Detector) customHits(g grid, area image.Rectangle) []Hit {
	// The refinement pass samples a margin around the original search strip.
	e, ok := g.lookup(regionKey{kind: customLane}, area.Inset(-int(math.Ceil(30*g.scale))))
	if !ok {
		d.integralArea(g.img, area)
		e.hits = aligned(d.region(g.img, area, 46*g.scale, 78*g.scale, 0))
	}
	// fourFromHits sorts, numbers and augments its input with current recipe parts.
	return slices.Clone(e.hits)
}
