package input

import "testing"

func TestPick(t *testing.T) {
	wide := Display{1, 0, 0, 1920, 1080}
	tall := Display{2, -1080, -420, 1080, 1920}
	ds := []Display{wide, tall}
	for _, c := range []struct {
		say    string
		cx, cy float64
		want   uint32
	}{
		{"bấm nút Lọc", 900, 500, 1},
		{"bấm nút Lọc", -500, 500, 2},
		{"trên Màn Dọc đang có gì?", 900, 500, 2},
		{"xem màn hình ngang, có gì", -500, 500, 1},
		{"màn hình chính đang mở gì", -500, 500, 1},
		{"mở Safari ở màn phụ.", 900, 500, 2},
		{"xem màn kia", 900, 500, 2},
		{"xem màn kia", -500, 500, 1},
		{"trên màn hình đang có gì", -500, 500, 2},
		{"tìm màn ngangnhiên", -500, 500, 2},
		{"bấm nút Lọc", 9999, 9999, 1},
	} {
		if got := Pick(c.say, ds, c.cx, c.cy).ID; got != c.want {
			t.Errorf("Pick(%q at %v,%v) = %d, want %d", c.say, c.cx, c.cy, got, c.want)
		}
	}
	if got := Pick("màn dọc", ds[:1], 1, 1).ID; got != 1 {
		t.Errorf("one screen: got %d", got)
	}
}
