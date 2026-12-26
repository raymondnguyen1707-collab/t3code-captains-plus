#import <ScreenCaptureKit/ScreenCaptureKit.h>
#include <unistd.h>
#include "_cgo_export.h"

// Sink hands each complete frame (SCK sends one only when the screen changed)
// to Go. Dirty rects come in display points; scale makes them frame pixels.
@interface ODSink : NSObject <SCStreamOutput, SCStreamDelegate>
@property double scale;
@end

@implementation ODSink
- (void)stream:(SCStream *)s didOutputSampleBuffer:(CMSampleBufferRef)sb ofType:(SCStreamOutputType)type {
	if (type != SCStreamOutputTypeScreen) return;
	CFArrayRef atts = CMSampleBufferGetSampleAttachmentsArray(sb, false);
	if (!atts || CFArrayGetCount(atts) == 0) return;
	NSDictionary *a = (__bridge NSDictionary *)CFArrayGetValueAtIndex(atts, 0);
	if ([a[SCStreamFrameInfoStatus] integerValue] != SCFrameStatusComplete) return;
	CVPixelBufferRef pb = CMSampleBufferGetImageBuffer(sb);
	if (!pb) return;
	NSArray *dr = a[SCStreamFrameInfoDirtyRects];
	int n = (int)dr.count, rects[4 * (n ? n : 1)];
	for (int i = 0; i < n; i++) {
		CGRect r;
		CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)dr[i], &r);
		rects[4*i] = r.origin.x * self.scale, rects[4*i+1] = r.origin.y * self.scale;
		rects[4*i+2] = CGRectGetMaxX(r) * self.scale + 1, rects[4*i+3] = CGRectGetMaxY(r) * self.scale + 1;
	}
	CVPixelBufferLockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
	odFrame(CVPixelBufferGetBaseAddress(pb), (int)CVPixelBufferGetWidth(pb), (int)CVPixelBufferGetHeight(pb),
		(int)CVPixelBufferGetBytesPerRow(pb), rects, n);
	CVPixelBufferUnlockBaseAddress(pb, kCVPixelBufferLock_ReadOnly);
}

- (void)stream:(SCStream *)s didStopWithError:(NSError *)e {
	fprintf(stderr, "opendive: capture stopped: %s\n", e.description.UTF8String);
	exit(1);
}
@end

// filterFor leaves out this process, except window keep, and the hidden apps
// with every window they open. It returns the hidden apps' ids in pids.
static SCContentFilter *filterFor(SCShareableContent *c, SCDisplay *d, unsigned int keep, NSArray<NSString *> *prefixes, NSMutableSet *pids) {
	NSMutableArray *apps = [NSMutableArray array], *kept = [NSMutableArray array];
	for (SCRunningApplication *a in c.applications) {
		BOOL out = a.processID == getpid();
		for (NSString *p in prefixes) out = out || (p.length && [a.bundleIdentifier hasPrefix:p]);
		if (out) { [apps addObject:a]; [pids addObject:@(a.processID)]; }
	}
	for (SCWindow *w in c.windows) if (w.windowID == keep) [kept addObject:w];
	return [[SCContentFilter alloc] initWithDisplay:d excludingApplications:apps exceptingWindows:kept];
}

// refresh hides an app of the list that started after the capture did.
static void refresh(SCStream *st, unsigned int display, unsigned int keep, NSArray<NSString *> *prefixes, NSSet *known) {
	dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_global_queue(0, 0), ^{
		[SCShareableContent getShareableContentExcludingDesktopWindows:NO onScreenWindowsOnly:NO completionHandler:^(SCShareableContent *c, NSError *e) {
			NSMutableSet *now = [NSMutableSet set];
			SCDisplay *d = c.displays.firstObject;
			for (SCDisplay *x in c.displays) if (x.displayID == display) d = x;
			SCContentFilter *f = d ? filterFor(c, d, keep, prefixes, now) : nil;
			if (!f || [now isEqual:known]) { refresh(st, display, keep, prefixes, known); return; }
			[st updateContentFilter:f completionHandler:^(NSError *ue) { refresh(st, display, keep, prefixes, ue ? known : now); }];
		}];
	});
}

static ODSink *sink;
static SCStream *stream;

const char *od_capture_start(unsigned int display, int width, int fps, unsigned int keep, const char *hidden) {
	NSArray<NSString *> *prefixes = [@(hidden) componentsSeparatedByString:@"\n"];
	__block const char *err = NULL;
	dispatch_semaphore_t done = dispatch_semaphore_create(0);
	[SCShareableContent getShareableContentExcludingDesktopWindows:NO onScreenWindowsOnly:NO completionHandler:^(SCShareableContent *c, NSError *e) {
		if (e) { err = strdup(e.description.UTF8String); dispatch_semaphore_signal(done); return; }
		SCDisplay *d = c.displays.firstObject;
		for (SCDisplay *x in c.displays) if (x.displayID == display) d = x;
		if (!d) { err = strdup("no display"); dispatch_semaphore_signal(done); return; }
		NSMutableSet *pids = [NSMutableSet set];
		SCContentFilter *f = filterFor(c, d, keep, prefixes, pids);
		SCStreamConfiguration *cfg = [SCStreamConfiguration new];
		cfg.width = width;
		cfg.height = width * d.height / d.width;
		cfg.minimumFrameInterval = CMTimeMake(1, fps);
		cfg.showsCursor = NO;
		cfg.queueDepth = 3;
		cfg.pixelFormat = kCVPixelFormatType_32BGRA;
		sink = [ODSink new];
		sink.scale = (double)width / d.width;
		stream = [[SCStream alloc] initWithFilter:f configuration:cfg delegate:sink];
		NSError *ae;
		if (![stream addStreamOutput:sink type:SCStreamOutputTypeScreen sampleHandlerQueue:dispatch_queue_create("capture", NULL) error:&ae]) {
			err = strdup(ae.description.UTF8String); dispatch_semaphore_signal(done); return;
		}
		[stream startCaptureWithCompletionHandler:^(NSError *se) {
			if (se) err = strdup(se.description.UTF8String);
			else refresh(stream, display, keep, prefixes, pids);
			dispatch_semaphore_signal(done);
		}];
	}];
	dispatch_semaphore_wait(done, DISPATCH_TIME_FOREVER);
	return err;
}
