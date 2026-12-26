// Package speech has only the type of upstream's recognized words: here the
// voice assistant in T3 listens, and requests come in as text.
package speech

import "time"

// Words is a recognized phrase: partial (replaced by the next) or final.
type Words struct {
	At    time.Time // the end of the last word
	Text  string
	Final bool
}
