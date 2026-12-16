package live

import (
	"image"
	"math"
	"sort"
)

// Return/cancel states share art with the parent spell. Only the parent
// can roll as an augment. Retain both pictures for hero recognition.
func augmentID(id string) string {
	switch id {
	case "crystal_maiden_freezing_field_stop":
		return "crystal_maiden_freezing_field"
	case "kez_shodo_sai_parry_cancel":
		return "kez_shodo_sai"
	case "kunkka_return":
		return "kunkka_x_marks_the_spot"
	}
	return id
}

// The ability is inset inside a rarity ring. Different text lengths change
// the centre of the socket. Compare only the unobstructed inner disc.
func readAugment(g grid, x float64) string {
	m := &masks[augment]
	type fit struct {
		index             int
		score, x, y, size float64
	}
	candidates := make([]fit, len(m.templates))
	var v vector
	for y := 192.; y <= 238; y += 2 {
		for _, size := range []float64{36, 41, 46, 51, 56, 32} {
			for _, dx := range []float64{-.75, 1.25, -2.75} {
				if !m.read(g, x+dx, y, size, &v) {
					continue
				}
				for i := range m.templates {
					score := dot(&v, &m.templates[i].v, m.dim)
					if score > candidates[i].score {
						candidates[i] = fit{i, score, x + dx, y, size}
					}
				}
			}
		}
	}
	sort.Slice(candidates, func(i, j int) bool { return candidates[i].score > candidates[j].score })
	var name string
	var best, second float64
	// Only refine plausible icons, including the nearest competitors.
	for _, f := range candidates[:min(8, len(candidates))] {
		if f.score < .51 {
			break
		}
		t := &m.templates[f.index]
		score := f.score
		for _, dx := range []float64{-1, 0, 1} {
			for _, dy := range []float64{-1, 0, 1} {
				for _, ds := range []float64{-2, 0, 2} {
					if m.read(g, f.x+dx, f.y+dy, f.size+ds, &v) {
						score = max(score, dot(&v, &t.v, m.dim))
					}
				}
			}
		}
		if score > best {
			if name != augmentID(t.name) {
				second = best
			}
			name, best = augmentID(t.name), score
		} else if augmentID(t.name) != name && score > second {
			second = score
		}
	}
	if best < .765 || best-second < .055 {
		return ""
	}
	return name
}

// Recognise event-specific HUD decorations independently of the hero. Dota
// menus, ordinary matches and score screens may still contain inventory icons.
func eventMarkers(g grid) bool {
	type counts struct{ wine, red, gold, green, light, total int }
	sample := func(x, y, w, h float64, left bool) counts {
		var c counts
		x0 := g.x(x)
		if left {
			x0 = x * g.scale
		}
		for j := int(y * g.scale); j < int((y+h)*g.scale); j += 2 {
			for i := int(x0); i < int(x0+w*g.scale); i += 2 {
				if !image.Pt(i, j).In(g.img.Bounds()) {
					continue
				}
				p := g.img.Pix[j*g.img.Stride+i*4:]
				r, a, b := int(p[0]), int(p[1]), int(p[2])
				c.total++
				if r >= 28 && r > a*2 && r > b*13/10 && b > a {
					c.wine++
				}
				if r > 80 && r > a*18/10 && r > b*14/10 {
					c.red++
				}
				if r >= 130 && r >= a && a >= b+14 && a > 80 {
					c.gold++
				}
				if a > 120 && a > r+17 && a > b+32 {
					c.green++
				}
				if r > 167 && a > 150 && b > 105 {
					c.light++
				}
			}
		}
		return c
	}
	// Event round banner, shield, lives and party HP bars.
	top := sample(945, 14, 158, 45, false)
	gold := sample(949, 72, 149, 19, false)
	banner := top.total > 0 && top.wine*6 > top.total && top.light*80 > top.total && gold.gold*48 > gold.total
	shield := sample(9, 59, 37, 40, true)
	hearts := sample(184, 49, 325, 35, true)
	health := sample(175, 5, 341, 11, true)
	party := shield.red*7 > shield.total && (hearts.red*17 > hearts.total || health.green*15 > health.total)
	if banner || party {
		return true
	}
	// Party overlay can be hidden at low health or on nonstandard aspect ratios.
	stage := sample(24, 955, 185, 125, true)
	return top.wine*6 > top.total && top.light*90 > top.total && stage.wine*5 > stage.total
}

// Observe deliberately has no free-form offer fallback. Arbitrary aligned
// icons from post-game summaries can be inspected offline, but are never
// forwarded to the HUD. Non-standard 4-column shops retain geometry checks.
func (d *Detector) Observe(img *image.RGBA) Result {
	empty := Result{Active: true}
	w, h := img.Rect.Dx(), img.Rect.Dy()
	if w < 540 || h < 350 {
		empty.Failed = true
		return empty
	}
	grids := d.grids(img)
	if r, ok := layoutIn(grids); ok {
		// Two end-of-match item pictures alone do not prove that the shop is open.
		confirmed := r.Layout == "souvenir" || r.Augment != "" || r.Limited[0] != ""
		for _, hit := range r.Offers {
			confirmed = confirmed || len(hit.Parts) > 0
		}
		if !confirmed {
			for _, g := range grids {
				if unusualShop(g) {
					confirmed = true
					break
				}
			}
		}
		if confirmed {
			r.Event = true
			return r
		}
	}
	for _, g := range grids {
		if !eventMarkers(g) {
			continue
		}
		hud := Result{Active: true}
		support := readHUD(g, &hud)
		if support < .82 && len(hud.Inventory) == 0 {
			continue
		}
		hud.Event = true
		// A shop panel has a horizontal row of item art above the components.
		// Restrict expensive fallback to four plausible columns on that strip.
		if unusualShop(g) {
			area := image.Rect(max(0, int(g.x(100))), int(175*g.scale), min(w, int(g.x(1770))), int(285*g.scale))
			hits := d.customHits(g, area)
			if len(hits) == 4 {
				if shop, ok := fourFromHits(grids, hits); ok {
					shop.Event = true
					return shop
				}
			}
		}
		return hud
	}
	return empty
}

func unusualShop(g grid) bool {
	// The gold line above the shop and the dark purple band behind the gear.
	n, purple, gold := 0, 0, 0
	for x := 420.; x <= 1310; x += 20 {
		for y := 96.; y <= 101; y += 1 {
			i, j := int(math.Round(g.x(x))), int(y*g.scale)
			if !image.Pt(i, j).In(g.img.Bounds()) {
				continue
			}
			p := g.img.Pix[j*g.img.Stride+i*4:]
			if p[0] > 98 && p[0] > p[1] && p[1] > p[2] {
				gold++
				break
			}
		}
		i, j := int(g.x(x)), int(180*g.scale)
		if !image.Pt(i, j).In(g.img.Bounds()) {
			continue
		}
		p := g.img.Pix[j*g.img.Stride+i*4:]
		if p[2] > p[1] && p[0] > p[1] && p[1] < 65 {
			purple++
		}
		n++
	}
	return n > 0 && gold*3 > n && purple*2 > n
}

// Tooltip slots can look like the same souvenir at two grid positions.
// Verify the tall card backgrounds against the gutters on both sides.
func souvenirCards(g grid, row layout, hits []Hit) bool {
	names := map[string]bool{}
	for _, hit := range hits {
		names[hit.Name] = true
	}
	if len(names) < 2 {
		return false
	}
	sample := func(x, y float64) int {
		i, j := int(g.x(x)), int(y*g.scale)
		if !image.Pt(i, j).In(g.img.Bounds()) {
			return -1
		}
		p := g.img.Pix[j*g.img.Stride+i*4:]
		return int(p[0]) + int(p[1]) + int(p[2])
	}
	count := 0
	for slot := 0; slot < row.columns; slot++ {
		cx := row.middle + (float64(slot)-1)*row.gap
		edges := 0
		for _, dir := range []float64{-1, 1} {
			for y := 355.; y < 735; y += 19 {
				inside, outside := sample(cx+dir*136, y), sample(cx+dir*169, y)
				if inside >= 0 && outside >= 0 && inside > outside+18 {
					edges++
				}
			}
		}
		if edges >= 18 {
			count++
		}
	}
	return count >= 2
}
