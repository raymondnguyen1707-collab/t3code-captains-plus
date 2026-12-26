#import <AppKit/AppKit.h>

static NSInteger ours; // the clipboard's change count after our text

// od_clip_put puts text on the clipboard and returns a copy of what was there.
// The mark makes clipboard managers skip our text.
void *od_clip_put(const char *text) {
	NSPasteboard *b = NSPasteboard.generalPasteboard;
	NSMutableArray *old = [NSMutableArray array];
	for (NSPasteboardItem *i in b.pasteboardItems) {
		NSPasteboardItem *c = [NSPasteboardItem new];
		for (NSPasteboardType t in i.types) {
			NSData *d = [i dataForType:t];
			if (d) [c setData:d forType:t];
		}
		[old addObject:c];
	}
	[b clearContents];
	NSPasteboardItem *n = [NSPasteboardItem new];
	[n setString:@(text) forType:NSPasteboardTypeString];
	[n setData:NSData.data forType:@"org.nspasteboard.TransientType"];
	[b writeObjects:@[n]];
	ours = b.changeCount;
	return (__bridge_retained void *)old;
}

// od_clip_back restores the clipboard, unless something was copied since.
void od_clip_back(void *p) {
	NSArray *old = (__bridge_transfer NSArray *)p;
	NSPasteboard *b = NSPasteboard.generalPasteboard;
	if (b.changeCount != ours) return;
	[b clearContents];
	if (old.count) [b writeObjects:old];
}
