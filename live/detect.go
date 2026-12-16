// Package live compares visible icons only. No network, process or game APIs.
package live

import (
	_ "embed"
	"image"
	"math"
	"math/bits"
	"sort"
	"strings"
)

//go:embed icons.bin
var icons []byte

type RGB struct{ r, g, b int32 }
type pattern struct {
	name, spell string
	thumb       [16]RGB
	fine        []byte
	peak, index int
}

const templateBlocks = 4 // 256 thumbnails per type

type group struct {
	w         int
	positions [16]int
	templates []pattern
	allow     [5][256][templateBlocks]uint64
}

var groups [3]group

func init() {
	for i := range groups {
		g := &groups[i]
		g.w = 8
		if i == 0 {
			g.w = 11
		}
		for j, p := range [][2]int{{3, 4}, {5, 2}, {2, 2}, {5, 5}, {2, 5}, {4, 3}, {4, 6}, {1, 4}, {6, 4}, {4, 1}, {3, 2}, {2, 3}, {4, 5}, {5, 3}, {3, 5}, {5, 4}} {
			g.positions[j] = p[1]*g.w + (2*p[0]+1)*g.w/16
		}
	}
	for data := icons; len(data) > 0; {
		g, s := &groups[data[0]], int(data[1])
		t := pattern{name: string(data[2 : 2+s])}
		data = data[2+s:]
		if dataSpell, spell, ok := strings.Cut(t.name, "\t"); ok {
			t.name, t.spell = dataSpell, spell
		}
		count := g.w * 8 * 3
		t.fine = data[count : 10*count]
		low := 765
		var r, b, green int
		for j, off := range g.positions {
			p := data[off*3:]
			t.thumb[j] = RGB{int32(p[0]), int32(p[1]), int32(p[2])}
			low = min(low, int(p[0])+int(p[1])+int(p[2]))
			r += int(p[0])
			green += int(p[1])
			b += int(p[2])
			if val := int(p[0]) + int(p[1]) + int(p[2]); val > t.peak {
				t.peak = val
				t.index = j
			}
		}

		id := len(g.templates)
		for c, val := range []int{r / 16, green / 16, b / 16, t.peak / 3, low / 3} {
			tol := 20
			if c >= 3 {
				tol = 47
			}
			for a := max(0, val-tol); a <= min(255, val+tol); a++ {
				g.allow[c][a][id/64] |= 1 << uint(id%64)
			}
		}
		g.templates = append(g.templates, t)
		data = data[10*count:]
	}
}

type Hit struct {
	Name   string   `json:"n"`
	Slot   int      `json:"slot,omitempty"`
	Parts  []string `json:"parts,omitempty"`
	Done   []string `json:"done,omitempty"`
	X      float64  `json:"x"`
	Y      float64  `json:"y"`
	Size   float64  `json:"size"`
	Square bool     `json:"square"`
	Fit    float64  `json:"-"`
}
type Result struct {
	Limited      [2]string `json:"limited"`
	LimitedBoxes [2]*Box   `json:"limitedBoxes"`
	Event        bool      `json:"event"`
	Augment      string    `json:"augment,omitempty"`
	AugmentBox   *Box      `json:"augmentBox,omitempty"`
	ExtraBox     *Box      `json:"extraBox,omitempty"`

	Columns int            `json:"columns,omitempty"`
	Extra   string         `json:"extra,omitempty"`
	Layout  string         `json:"layout,omitempty"`
	Row     *Box           `json:"row,omitempty"`
	Boots   map[int]string `json:"boots,omitempty"`
	Slots   []string       `json:"slots,omitempty"`

	Active    bool     `json:"active"`
	Monitor   int      `json:"monitor"`
	Hero      string   `json:"hero,omitempty"`
	Inventory []string `json:"inventory,omitempty"`
	Offers    []Hit    `json:"offers,omitempty"`
	Failed    bool     `json:"failed,omitempty"`
}
type Detector struct {
	cache       scanCache
	origin      image.Point
	sum, pixels []RGB
	stride      int
}

func reserve(v []RGB, n int) []RGB {
	if cap(v) < n {
		return make([]RGB, n)
	}
	return v[:n]
}
func (d *Detector) integral(img *image.RGBA) {
	d.integralArea(img, img.Rect)
}
func (d *Detector) integralArea(img *image.RGBA, area image.Rectangle) {
	d.origin = area.Min
	w, h := area.Dx(), area.Dy()
	d.stride = w + 1
	d.sum = reserve(d.sum, (w+1)*(h+1))
	clear(d.sum[:w+1])
	for y := 0; y < h; y++ {
		row := img.Pix[(area.Min.Y+y)*img.Stride+4*area.Min.X:][:4*w]
		a, b := d.sum[y*(w+1):][:w+1], d.sum[(y+1)*(w+1):][:w+1]
		b[0] = RGB{}
		var r, g, bl int32
		for x := 1; x <= w; x++ {
			i := (x - 1) * 4
			r += int32(row[i])
			g += int32(row[i+1])
			bl += int32(row[i+2])
			b[x] = RGB{a[x].r + r, a[x].g + g, a[x].b + bl}
		}
	}
}
func (d *Detector) down(area image.Rectangle, w, h int) []RGB {
	d.pixels = reserve(d.pixels, w*h)
	edge := make([]int, w+1)
	for x := range edge {
		edge[x] = area.Min.X + (x*area.Dx()+w/2)/w
	}
	y0 := area.Min.Y
	for y := 0; y < h; y++ {
		y1 := area.Min.Y + ((y+1)*area.Dy()+h/2)/h
		a, b := d.sum[y0*d.stride:], d.sum[y1*d.stride:]
		left := edge[0]
		for x := 0; x < w; x++ {
			right := edge[x+1]
			n := int32((right - left) * (y1 - y0))
			p, q, r, s := a[left], a[right], b[left], b[right]
			d.pixels[y*w+x] = RGB{(p.r + s.r - r.r - q.r) / n, (p.g + s.g - r.g - q.g) / n, (p.b + s.b - r.b - q.b) / n}
			left = right
		}
		y0 = y1
	}
	return d.pixels
}

type guess struct {
	x, y, size float64
	err        int32
}
type shortlist [4]guess

func (q *shortlist) add(v guess) {
	for i, p := range q {
		if p.size == 0 || v.err < p.err {
			copy(q[i+1:], q[i:])
			q[i] = v
			return
		}
	}
}
func diff(a, b RGB) int32 {
	r, g, v := a.r-b.r, a.g-b.g, a.b-b.b
	return r*r + g*g + v*v
}
func search(g *group, p []RGB, w, h int, area image.Rectangle, candidates []shortlist) {
	var offset [16]int
	for i, v := range g.positions {
		offset[i] = v/g.w*w + v%g.w
	}
	dx, dy := float64(area.Dx())/float64(w), float64(area.Dy())/float64(h)
	for y := 0; y <= h-8; y++ {
		for x := 0; x <= w-g.w; x++ {
			i := y*w + x
			var r, b, green, peak int32
			dark := int32(765)
			for _, delta := range offset {
				v := p[i+delta]
				r += v.r
				b += v.b
				green += v.g
				s := v.r + v.g + v.b
				peak = max(peak, s)
				dark = min(dark, s)
			}
			if peak < 128 || peak-dark < 85 {
				continue
			}
			for k := 0; k*64 < len(g.templates); k++ {
				mask := g.allow[0][byte(r>>4)][k] & g.allow[1][byte(green>>4)][k] & g.allow[2][byte(b>>4)][k] & g.allow[3][byte(peak/3)][k] & g.allow[4][byte(dark/3)][k]
				for mask != 0 {
					id := 64*k + bits.TrailingZeros64(mask)
					mask &= mask - 1
					t := &g.templates[id]
					if diff(p[i+offset[t.index]], t.thumb[t.index]) > 20800 {
						continue
					}
					limit := int32(48 * 36 * 36)
					q := &candidates[id]
					if q[3].size > 0 {
						limit = q[3].err
					}
					var cost int32
					for j, d := range offset {
						cost += diff(p[i+d], t.thumb[j])
						if cost >= limit {
							break
						}
					}
					if cost < limit {
						q.add(guess{float64(area.Min.X) + (float64(x)+float64(g.w)*.5)*dx, float64(area.Min.Y) + float64(y+4)*dy, dy * 8, cost})
					}
				}
			}
		}
	}
}
func refine(img *image.RGBA, g *group, t *pattern, q guess, step int) float64 {
	w := g.w * 3
	inc := q.size / 24
	var aa, bb, ab, a, b, n int64
	var ca, cb [3]int64
	for y := 3; y < 21; y += step {
		row := int(q.y+(float64(y)-11.5)*inc) * img.Stride
		for x := 3; x < w-3; x += step {
			if w == 24 && (2*x-23)*(2*x-23)+(2*y-23)*(2*y-23) > 348 {
				continue
			}
			pos := row + 4*int(q.x+(float64(x)+.5-float64(w)/2)*inc)
			if pos < 0 || pos+2 >= len(img.Pix) {
				return -1
			}
			at := (y*w + x) * 3
			for k := 0; k < 3; k++ {
				u, v := int64(img.Pix[pos+k]), int64(t.fine[at+k])
				aa += u * u
				bb += v * v
				ab += u * v
				if step == 1 {
					ca[k] += u
					cb[k] += v
				}
				a += u
				b += v
				n++
			}
		}
	}
	cor := float64(ab*n-a*b) / math.Sqrt(max(1, float64(aa*n-a*a)*float64(bb*n-b*b)))
	rms := math.Sqrt(float64(aa+bb-2*ab) / float64(n))
	if step == 1 {
		m := n / 3
		aa *= m
		bb *= m
		ab *= m
		for k := range ca {
			aa -= ca[k] * ca[k]
			bb -= cb[k] * cb[k]
			ab -= ca[k] * cb[k]
		}
		spatial := float64(ab) / math.Sqrt(max(1, float64(aa)*float64(bb)))
		if spatial < .68 {
			return 0
		}
	}
	return cor - .0035*rms
}
func find(img *image.RGBA, kind int, g *group, candidates []shortlist) []Hit {
	var hits []Hit
	for id, list := range candidates {
		t := &g.templates[id]
		best := Hit{Fit: .729}
		if kind == 2 {
			best.Fit = .795
		}
		for _, q := range list {
			if q.size == 0 {
				break
			}
			rough := refine(img, g, t, q, 2)
			if rough < .39 {
				continue
			}
			cand := q
			for _, dy := range []float64{0, -.047, .047} {
				for _, dx := range []float64{0, -.047, .047} {
					for _, scale := range []float64{1, .94, 1.06} {
						v := guess{x: q.x + dx*q.size*float64(g.w)/8, y: q.y + dy*q.size, size: q.size * scale}
						if val := refine(img, g, t, v, 2); val > rough {
							cand = v
							rough = val
						}
					}
				}
			}
			if rough < .56 {
				continue
			}
			fine := refine(img, g, t, cand, 1)
			if fine < .85 && fine > .56 {
				center := cand
				for _, dy := range []float64{-.022, 0, .022} {
					for _, dx := range []float64{-.022, 0, .022} {
						v := center
						v.x += dx * v.size
						v.y += dy * v.size
						if val := refine(img, g, t, v, 1); val > fine {
							cand = v
							fine = val
						}
					}
				}
			}
			if fine > best.Fit {
				best = Hit{Name: t.name, X: cand.x, Y: cand.y, Size: cand.size, Square: kind != 0, Fit: fine}
			}
			if best.Fit > .905 {
				break
			}
		}
		if best.Name != "" {
			hits = append(hits, best)
		}
	}
	sort.Slice(hits, func(i, j int) bool { return hits[i].Fit > hits[j].Fit })
	distinct := hits[:0]
	for _, v := range hits {
		overlap := false
		for _, other := range distinct {
			if math.Hypot(v.X-other.X, v.Y-other.Y) < .78*max(v.Size, other.Size) {
				overlap = true
				break
			}
		}
		if !overlap {
			distinct = append(distinct, v)
		}
	}
	return distinct
}
func (d *Detector) region(img *image.RGBA, rect image.Rectangle, lo, hi float64, groupsToCheck ...int) []Hit {
	var queues [3][]shortlist
	for _, kind := range groupsToCheck {
		queues[kind] = make([]shortlist, len(groups[kind].templates))
	}
	for size := max(15., lo); size < hi; size *= 1.135 {
		w, h := int(8*float64(rect.Dx())/size+.5), int(8*float64(rect.Dy())/size+.5)
		if w < 8 || h < 8 {
			break
		}
		pixels := d.down(rect.Sub(d.origin), w, h)
		for _, kind := range groupsToCheck {
			search(&groups[kind], pixels, w, h, rect, queues[kind])
		}
	}
	var hits []Hit
	for _, kind := range groupsToCheck {
		hits = append(hits, find(img, kind, &groups[kind], queues[kind])...)
	}
	return hits
}
func (d *Detector) Detect(img *image.RGBA) Result {
	res := Result{Active: true}
	w, h := img.Rect.Dx(), img.Rect.Dy()
	if w < 540 || h < 350 {
		res.Failed = true
		return res
	}
	if known, ok := eventLayout(img); ok {
		return known
	}
	d.integral(img)
	unit := float64(min(h, w*3/4))
	// The major HUD elements are centered even on ultrawide displays.
	half := min(w/2, int(unit*.9))
	area := func(a, b, c, f float64) image.Rectangle {
		return image.Rect(w/2+int((a-.5)*2*float64(half)), int(b*float64(h)), w/2+int((c-.5)*2*float64(half)), int(f*float64(h)))
	}
	hits := d.region(img, area(.09, .145, .91, .795), .026*unit, .19*unit, 0, 1)
	// The last souvenir badges may still be visible until this frame is processed.
	// Their own thumbnails cannot be a new set of offers.
	filtered := hits[:0]
	for _, hit := range hits {
		if hit.Square && math.Abs(hit.Y/float64(h)-.244) < .025 && hit.Size < .045*float64(h) {
			continue
		}
		filtered = append(filtered, hit)
	}
	res.Offers = aligned(filtered)
	// Unusual shop spacing can still be anchored using the actual icon
	// centres. Never infer columns from an unaligned group of components.
	if len(res.Offers) == 4 {
		if shop, ok := fourFromHits(eventGrids(img), res.Offers); ok {
			return shop
		}
	}
	// Fixed inventory slots also work outside a shop. A free search returns
	// just one hit per template and loses both duplicates and dim icons.
	if hud, ok := eventHUD(img); ok {
		res.Inventory, res.Slots, res.Boots, res.Hero = hud.Inventory, hud.Slots, hud.Boots, hud.Hero
		if res.Hero != "" {
			return res
		}
	}
	abilities := d.region(img, area(.30, .812, .62, .997), .027*unit, .082*unit, 2)
	if len(abilities) > 0 {
		hero := abilities[0].Name
		agree := true
		for _, v := range abilities {
			if v.Name != hero {
				agree = false
			}
		}
		if agree {
			res.Hero = hero
		}
	}
	if len(res.Slots) > 0 {
		return res
	}
	for _, v := range d.region(img, area(.565, .81, .795, .999), .019*unit, .062*unit, 0) {
		if v.Fit > .787 && len(res.Inventory) < 9 {
			res.Inventory = append(res.Inventory, v.Name)
		}
	}
	return res
}

// A shop or a selection has at least two similarly sized tiles. Reject
// isolated coincidences and mixed icons from the map or bottom HUD.
func aligned(hits []Hit) []Hit {
	var best []Hit
	var bestScore float64
	for _, a := range hits {
		for _, vertical := range []bool{false, true} {
			row := []Hit{a}
			for _, b := range hits {
				if a.Square != b.Square || a.Name == b.Name || math.Abs(a.Size-b.Size) > .27*a.Size {
					continue
				}
				dx, dy := math.Abs(a.X-b.X), math.Abs(a.Y-b.Y)
				if vertical {
					dx, dy = dy, dx
				}
				if dy <= a.Size*.49 && dx > a.Size*1.04 {
					row = append(row, b)
				}
			}
			if len(row) < 2 {
				continue
			}
			sort.Slice(row, func(i, j int) bool { return row[i].Fit > row[j].Fit })
			limit := 3
			if !vertical && !a.Square {
				limit = 4
			}
			row = row[:min(limit, len(row))]
			score := 0.
			for _, v := range row {
				score += v.Fit
			}
			if len(row) == 2 && score < 1.565 {
				continue
			}
			if score > bestScore {
				bestScore = score
				best = row
			}
		}
	}
	return best
}
