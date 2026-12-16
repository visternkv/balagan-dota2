package live

import (
	_ "embed"
	"encoding/json"
	"image"
	"math"
	"sort"
	"sync"
)

// Row is expressed in fractions of the captured client. Convert once into
// fractions of the monitor so the Electron DIP and Win32 pixel paths agree.
type Box struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
	W float64 `json:"w"`
	H float64 `json:"h"`
}

func (b *Box) toDisplay(client, screen image.Rectangle) {
	if screen.Empty() {
		return
	}
	w, h := float64(screen.Dx()), float64(screen.Dy())
	b.X = (float64(client.Min.X-screen.Min.X) + b.X*float64(client.Dx())) / w
	b.Y = (float64(client.Min.Y-screen.Min.Y) + b.Y*float64(client.Dy())) / h
	b.W *= float64(client.Dx()) / w
	b.H *= float64(client.Dy()) / h
}

//go:embed recipes.json
var recipeBytes []byte
var recipes map[string][][]string

// Fixed anchors on a 2048 x 1152 HUD. Keep the original slot numbers when
// a tooltip covers part of a row.
type layout struct {
	name                              string
	group, columns                    int
	middle, gap, y, size, top, height float64
}

var rows = []layout{
	{"souvenir", 1, 3, 1195, 338, 382, 62, 246, 68},
	{"shop", 0, 3, 861, 322.5, 226.5, 61, 84, 36},
	{"shop", 0, 4, 861, 322.5, 226.5, 61, 84, 36},
	{"shop", 0, 4, 861, 241.875, 226.5, 61, 84, 36},
}

type grid struct {
	cache         *scanCache
	img           *image.RGBA
	scale, origin float64
}

func (g grid) x(v float64) float64 { return g.origin + v*g.scale }

// Exclude the round frames, warning badges, hotkey letters and cooldown
// counter. Center and normalize each feature vector for dimmed icons.
type vector [3 * 12 * 16]float32
type samplePoint struct{ x, y int }
type descriptor struct {
	name string
	v    vector
}
type matcher struct {
	kind, width, dim int
	points           []samplePoint
	templates        []descriptor
}

const inventory = 3
const cooldown = 4

const augment = 5

var masks [6]matcher
var initMasks sync.Once

func buildMasks() {
	if err := json.Unmarshal(recipeBytes, &recipes); err != nil {
		panic(err)
	}
	for kind := range masks {
		source := kind
		if kind >= inventory {
			source = 0
		}
		if kind == augment {
			source = 2
		}
		g := &groups[source]
		m := &masks[kind]
		m.kind, m.width = kind, g.w*3
		for y := 2; y < 22; y += 2 {
			for x := 2; x < m.width-2; x += 2 {
				dx, dy := float64(x)-11.5, float64(y)-11.5
				// Aura, sockets and rarity ring obscure the edge of an augment.
				if kind == augment && (dx*dx+dy*dy > 82 || dx < -4 && dy < -3) {
					continue
				}
				if kind == 1 && (dx*dx+dy*dy > 92 || dx > 6 && dy < -4) {
					continue
				}
				if kind == 2 && ((math.Abs(dx) < 7 && math.Abs(dy) < 5) || dy > 8) {
					continue
				}
				// The lower-left sockets can be bright even on a dimmed item.
				if source == 0 && x <= 7 && y >= 16 {
					continue
				}
				if source == 0 && kind >= inventory && y < 5 {
					continue
				}
				// When a large timer is present only trust the perimeter.
				if kind == cooldown && x >= 9 && x <= 23 && y >= 6 && y <= 17 {
					continue
				}
				m.points = append(m.points, samplePoint{x, y})
			}
		}
		m.dim = len(m.points) * 3
		for _, t := range g.templates {
			d := descriptor{name: t.name}
			if kind == augment {
				d.name = t.spell
			}
			// The last two item templates are the agility and intelligence variants.
			if kind >= inventory && t.name == "Power Treads" {
				switch len(m.templates) {
				case len(g.templates) - 2:
					d.name = "treads-agi"
				case len(g.templates) - 1:
					d.name = "treads-int"
				}
			}
			for i, p := range m.points {
				m.add(&d.v, i, t.fine[(p.y*m.width+p.x)*3:])
			}
			if normalize(&d.v, m.dim) {
				m.templates = append(m.templates, d)
			}
		}
	}
}
func (m *matcher) add(v *vector, i int, rgb []byte) {
	r, g, b := float32(rgb[0]), float32(rgb[1]), float32(rgb[2])
	if m.kind == 2 {
		c := r*.299 + g*.587 + b*.114
		r, g, b = c, c, c
	}
	v[i*3], v[i*3+1], v[i*3+2] = r, g, b
}
func normalize(v *vector, n int) bool {
	var sum [3]float32
	for i := 0; i < n; i += 3 {
		sum[0] += v[i]
		sum[1] += v[i+1]
		sum[2] += v[i+2]
	}
	avg := (sum[0] + sum[1] + sum[2]) / float32(n)
	for k := range sum {
		sum[k] = sum[k]*2.4/float32(n) + avg*.2
	}
	var mag float32
	for i := 0; i < n; i++ {
		v[i] -= sum[i%3]
		mag += v[i] * v[i]
	}
	if mag < 36*float32(n) {
		return false
	}
	scale := float32(1 / math.Sqrt(float64(mag)))
	for i := 0; i < n; i++ {
		v[i] *= scale
	}
	return true
}
func (m *matcher) read(g grid, cx, cy, h float64, v *vector) bool {
	step := h * g.scale / 24
	x0, y0 := g.x(cx)-step*float64(m.width-1)/2, cy*g.scale-11.5*step
	for i, p := range m.points {
		x, y := int(x0+step*float64(p.x)), int(y0+step*float64(p.y))
		if x < 0 || y < 0 || x >= g.img.Rect.Dx() || y >= g.img.Rect.Dy() {
			return false
		}
		m.add(v, i, g.img.Pix[y*g.img.Stride+x*4:])
	}
	return normalize(v, m.dim)
}

// Independent sums avoid serialising hundreds of floating point additions
// for each template. Keep the tail: the masks have different dimensions.
func dot(a, b *vector, n int) float64 {
	x, y := a[:n], b[:n]
	var s0, s1, s2, s3 float32
	i := 0
	for ; i+3 < n; i += 4 {
		s0 += x[i] * y[i]
		s1 += x[i+1] * y[i+1]
		s2 += x[i+2] * y[i+2]
		s3 += x[i+3] * y[i+3]
	}
	for ; i < n; i++ {
		s0 += x[i] * y[i]
	}
	return float64((s0 + s1) + (s2 + s3))
}

func highDagon(name string) bool {
	return name == "Dagon 3" || name == "Dagon 4" || name == "Dagon 5"
}

// Search a few pixels either side to allow for rounding by Panorama. Require a
// margin over other names. Several ability/boot variants may have the same name.
func matchUncached(g grid, kind int, cx, cy, size float64) (string, float64) {
	m := &masks[kind]
	var v vector
	best, second, name, runnerUp := 0., 0., "", ""
	search := func(scales, offsets []float64) bool {
		for _, s := range scales {
			for _, dy := range offsets {
				for _, dx := range offsets {
					if !m.read(g, cx+dx*size, cy+dy*size, size*s, &v) {
						continue
					}
					for i := range m.templates {
						t := &m.templates[i]
						score := dot(&v, &t.v, m.dim)
						if score > best {
							if name != t.name {
								second, runnerUp = best, name
							}
							best, name = score, t.name
						} else if t.name != name && score > second {
							second, runnerUp = score, t.name
						}
					}
					if best > .94 && best-second > .045 {
						return true
					}
				}
			}
		}
		return false
	}
	if search([]float64{1, .935, 1.065}, []float64{0, -.042, .042}) {
		return name, best
	}
	if best >= .52 && best < .795 && (kind == 0 || kind == 1 || kind == inventory) {
		search([]float64{1, .90, 1.10}, []float64{-.085, 0, .085})
	}
	limit := .795
	if kind == 2 {
		limit = .72
	} else if kind == cooldown {
		limit = .835
	}
	// Levels 3–5 of Dagon share the same shape. Even a perfect
	// reference differs by only 0.036–0.044 from its closest level.
	// Only narrow their mutual margin at high absolute confidence.
	margin := .045
	if highDagon(name) && highDagon(runnerUp) {
		limit, margin = .87, .012
	}
	if best < limit || best-second < margin {
		return "", best
	}
	return name, best
}

// Parts can be pushed down by bonus/penalty rows. Search vertically only in
// the icon lane for this product, limiting matches to real recipe ingredients.
func scanParts(g grid, hit *Hit, gap float64) {
	counts := map[string]int{}
	for _, recipe := range recipes[hit.Name] {
		n := map[string]int{}
		for _, part := range recipe {
			n[part]++
			counts[part] = max(n[part], counts[part])
		}
	}
	if len(counts) == 0 {
		return
	}
	m := &masks[0]
	var allowed []*descriptor
	for i := range m.templates {
		t := &m.templates[i]
		if counts[t.name] > 0 {
			allowed = append(allowed, t)
		}
	}
	var v vector
	var matches []Hit
	middle := (hit.X - g.origin) / g.scale
	// The component icon is inset from the left edge of this product.
	width := min(322.5, gap)
	cx := middle - width/2 + 62.75
	for y := 326.; y <= 875; y += 2 {
		for _, h := range []float64{48, 45, 51} {
			if !m.read(g, cx, y, h, &v) {
				continue
			}
			for _, d := range allowed {
				score := dot(&v, &d.v, m.dim)
				if score > .78 {
					matches = append(matches, Hit{Name: d.name, Y: y, Fit: score})
				}
			}
		}
	}
	sort.Slice(matches, func(i, j int) bool { return matches[i].Fit > matches[j].Fit })
	var kept []Hit
	for _, p := range matches {
		if counts[p.Name] <= 0 {
			continue
		}
		conflict := false
		for _, k := range kept {
			if math.Abs(p.Y-k.Y) < 40 {
				conflict = true
				break
			}
		}
		if !conflict {
			kept = append(kept, p)
			counts[p.Name]--
		}
	}
	sort.Slice(kept, func(i, j int) bool { return kept[i].Y < kept[j].Y })
	for _, p := range kept {
		hit.Parts = append(hit.Parts, p.Name)
		if ownedTick(g, cx+width-106.5, p.Y) {
			hit.Done = append(hit.Done, p.Name)
		}
	}
}

// An owned row has a small green check at its right edge. A dark tile
// alone can mean many things. Only count a tick next to a matched part,
// and keep this evidence local to the recipe, never the bag or achievement.
func ownedTick(g grid, cx, cy float64) bool {
	box := image.Rect(int(g.x(cx-13)), int((cy-11)*g.scale), int(g.x(cx+13)), int((cy+11)*g.scale))
	if !box.In(image.Rect(0, 0, g.img.Rect.Dx(), g.img.Rect.Dy())) {
		return false
	}
	green, dark := 0, 0
	for y := box.Min.Y; y < box.Max.Y; y++ {
		for x := box.Min.X; x < box.Max.X; x++ {
			p := g.img.Pix[y*g.img.Stride+x*4:]
			r, v, b := int(p[0]), int(p[1]), int(p[2])
			if r+v+b < 120 {
				dark++
			}
			if v >= 14 && v > r+9 && v > b+6 && 3*v > 4*max(r, b) {
				green++
			}
		}
	}
	n := box.Dx() * box.Dy()
	return n > 0 && dark*2 > n && green*22 >= n && green*2 < n
}

// Augment text wraps above the limited offer. First try its usual position,
// then locate the icon vertically and verify it using the full slot matcher.
func limitedOffer(g grid, x float64) (string, float64) {
	if n, _ := matchSlot(g, 0, x, 393, 48); n != "" {
		return n, 393
	}
	m := &masks[0]
	var v vector
	best, cy := .60, 0.
	for y := 354.; y <= 558; y += 3 {
		if !m.read(g, x, y, 48, &v) {
			continue
		}
		for i := range m.templates {
			if score := dot(&v, &m.templates[i].v, m.dim); score > best {
				best, cy = score, y
			}
		}
	}
	if cy == 0 {
		return "", 0
	}
	n, _ := matchSlot(g, 0, x, cy, 48)
	return n, cy
}

func readHUD(g grid, r *Result) float64 {
	r.Slots = make([]string, 6)
	for i := range r.Slots {
		x, y := 1215+float64(i%3)*69.5, 1030+float64(i/3)*51
		n, _ := matchSlot(g, inventory, x, y, 47)
		if n == "" {
			n, _ = matchSlot(g, cooldown, x, y, 47)
		}
		if n != "" {
			if n == "treads-agi" || n == "treads-int" {
				if r.Boots == nil {
					r.Boots = map[int]string{}
				}
				r.Boots[i] = n
				n = "Power Treads"
			}
			r.Slots[i] = n
			r.Inventory = append(r.Inventory, n)
		}
	}
	var strongest float64
	votes := map[string]float64{}
	for i := 0; i < 4; i++ {
		hero, fit := matchSlot(g, 2, 871+69.5*float64(i), 1037, 54)
		if hero != "" {
			votes[hero] += fit
		}
	}
	for name, v := range votes {
		if v > .83 && (v > strongest || v == strongest && name < r.Hero) {
			strongest = v
			r.Hero = name
		}
	}
	return strongest
}
func eventGrids(img *image.RGBA) []grid {
	w, h := float64(img.Rect.Dx()), float64(img.Rect.Dy())
	scales := []float64{h / 1152}
	// The Windows taskbar can clip just the bottom of a 16:9 screenshot.
	if w/h > 1.785 && w/h < 1.93 {
		scales = append(scales, w/2048)
	}
	grids := make([]grid, 0, len(scales))
	for _, scale := range scales {
		grids = append(grids, grid{img: img, scale: scale, origin: w/2 - 1024*scale})
	}
	return grids
}
func eventHUD(img *image.RGBA) (Result, bool) {
	for _, g := range eventGrids(img) {
		var hud Result
		support := readHUD(g, &hud)
		// Away from the shop there is no row of products to confirm
		// the layout. Require two abilities or an independent slot.
		if support >= 1.44 || (hud.Hero != "" && len(hud.Inventory) > 0) || len(hud.Inventory) >= 2 {
			return hud, true
		}
	}
	return Result{}, false
}
func (row layout) read(g grid) []Hit {
	var hits []Hit
	for i := 0; i < row.columns; i++ {
		cx := row.middle + (float64(i)-float64(row.columns-1)/2)*row.gap
		name, score := matchSlot(g, row.group, cx, row.y, row.size)
		if name != "" {
			hits = append(hits, Hit{Name: name, Slot: i + 1, X: g.x(cx), Y: row.y * g.scale, Size: row.size * g.scale, Square: row.group == 1, Fit: score})
		}
	}
	return hits
}

func (row layout) assemble(g grid, offers []Hit) (Result, bool) {
	w, h := float64(g.img.Rect.Dx()), float64(g.img.Rect.Dy())
	width := float64(row.columns) * row.gap
	left := row.middle - width/2
	r := Result{Active: true, Layout: row.name, Columns: row.columns, Offers: offers}
	r.Row = &Box{g.x(left) / w, row.top * g.scale / h, width * g.scale / w, row.height * g.scale / h}
	if row.name == "shop" {
		// Search the separate lane only to the right of the final column.
		side := left + width
		var cy float64
		r.Extra, cy, r.Augment = sideOffers(g, side)
		// Both badges sit beside the heading and clear the icon below.
		badge := func(y float64) *Box {
			b := &Box{g.x(side+260) / w, (y - 18) * g.scale / h, 42 * g.scale / w, 36 * g.scale / h}
			if b.X+b.W > 1 || b.Y < 0 || b.Y+b.H > 1 {
				return nil
			}
			return b
		}
		for i, offer := range limitedStack(g, side, r.Extra, cy) {
			if i == 0 && !offer.Square {
				r.Extra, cy = offer.Name, offer.Y
			}
			r.Limited[i] = offer.Name
			b := badge(offer.Y)
			if b != nil {
				right := g.x(side+316) / w
				if right+b.W <= 1 {
					b.X = right
				}
			}
			r.LimitedBoxes[i] = b
		}
		if r.Extra != "" {
			r.ExtraBox = badge(cy - 67)
		}

		if r.Augment != "" {
			r.AugmentBox = badge(137)
		}
		for i := range r.Offers {
			partsInColumn(g, &r.Offers[i], row.gap)
		}
		if len(r.Offers) == 1 {
			parts := len(r.Offers[0].Parts)
			if parts < 2 && (parts == 0 || r.Extra == "") {
				return Result{}, false
			}
		}
	}
	readHUD(g, &r)
	return r, true
}

func eventLayout(img *image.RGBA) (Result, bool) {
	return layoutIn(eventGrids(img))
}
func layoutIn(grids []grid) (Result, bool) {
	initMasks.Do(buildMasks)
	var best Result
	for _, g := range grids {
		for _, row := range rows {
			offers := row.read(g)
			if row.name == "souvenir" && !souvenirCards(g, row, offers) {
				continue
			}
			if len(offers) == 0 || len(offers) < 2 && (row.columns == 4 || row.name != "shop") {
				continue
			}
			if row.name == "shop" && row.columns == 3 {
				// The first three products can keep their usual positions
				// when a fourth product takes the place of the side panel.
				x := row.middle + 2*row.gap
				if n, score := matchSlot(g, 0, x, row.y, row.size); n != "" {
					offers = append(offers, Hit{Name: n, Slot: 4, X: g.x(x), Y: row.y * g.scale, Size: row.size * g.scale, Fit: score})
					row.columns = 4
					row.middle += row.gap / 2
				}
			}
			if len(offers) > len(best.Offers) {
				if result, ok := row.assemble(g, offers); ok {
					// On a clipped taskbar frame the first grid can find only
					// one coincident slot. Prefer the stronger, full row.
					if len(offers) == row.columns {
						return result, true
					}
					best = result
				}
			}
		}
	}
	return best, best.Row != nil
}

func fourFromHits(grids []grid, hits []Hit) (Result, bool) {
	sort.Slice(hits, func(i, j int) bool { return hits[i].X < hits[j].X })
	for _, g := range grids {
		dx := (hits[3].X - hits[0].X) / 3
		gap := dx / g.scale
		if gap < 205 || gap > 370 {
			continue
		}
		valid := true
		for i, v := range hits {
			if math.Abs(v.X-hits[0].X-float64(i)*dx) > dx*.06 || math.Abs(v.Y/g.scale-226.5) > 22 || math.Abs(v.Size/g.scale-61) > 16 {
				valid = false
				break
			}
		}
		if !valid {
			continue
		}
		for i := range hits {
			hits[i].Slot = i + 1
		}
		row := layout{"shop", 0, 4, ((hits[0].X+hits[3].X)/2 - g.origin) / g.scale, gap, 226.5, 61, 84, 36}
		return row.assemble(g, hits)
	}
	return Result{}, false
}
