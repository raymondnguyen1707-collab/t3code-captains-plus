#import <AppKit/AppKit.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#import <Vision/Vision.h>
#include <unistd.h>

static char *idOf(pid_t pid) {
	return strdup([NSRunningApplication runningApplicationWithProcessIdentifier:pid].bundleIdentifier.UTF8String ?: "");
}

// The window list is live. NSWorkspace needs a turn of the main run loop first.
static char *owner(BOOL anywhere, CGPoint p) {
	NSArray *ws = CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID));
	for (NSDictionary *w in ws) { // front to back
		CGRect r;
		if ([w[(id)kCGWindowLayer] intValue] != 0 || [w[(id)kCGWindowAlpha] doubleValue] == 0 || [w[(id)kCGWindowOwnerPID] intValue] == getpid()) continue;
		if (!CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)w[(id)kCGWindowBounds], &r)) continue;
		if (anywhere || CGRectContainsPoint(r, p)) return idOf([w[(id)kCGWindowOwnerPID] intValue]);
	}
	return strdup("");
}

char *od_at(double x, double y) { return owner(NO, CGPointMake(x, y)); }

char *od_front(void) {
	__block char *id;
	dispatch_sync(dispatch_get_main_queue(), ^{ id = idOf(NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier); });
	return id;
}

// od_ask shows a yes or no dialog that the frames leave out. No answer in a
// minute is no. Return means no, so that a stray key does not agree.
int od_ask(const char *text) {
	NSString *t = @(text);
	__block BOOL yes = NO;
	__block NSRunningApplication *before;
	dispatch_sync(dispatch_get_main_queue(), ^{
		before = NSWorkspace.sharedWorkspace.frontmostApplication;
		NSAlert *a = [NSAlert new];
		a.messageText = @"Trợ lý hỏi trước khi làm";
		a.informativeText = t;
		[a addButtonWithTitle:@"Không"];
		[a addButtonWithTitle:@"Đồng ý"].keyEquivalent = @"";
		a.window.sharingType = NSWindowSharingNone;
		a.window.level = NSStatusWindowLevel;
		NSTimer *late = [NSTimer timerWithTimeInterval:60 repeats:NO block:^(NSTimer *x) { [NSApp abortModal]; }];
		[NSRunLoop.mainRunLoop addTimer:late forMode:NSModalPanelRunLoopMode];
		[NSApp activateIgnoringOtherApps:YES];
		yes = [a runModal] == NSAlertSecondButtonReturn;
		[late invalidate];
		[a.window orderOut:nil];
		[before activateWithOptions:0];
	});
	usleep(400000); // the keys go to that app again
	return yes;
}

static id value(AXUIElementRef e, NSString *name) {
	CFTypeRef v = NULL;
	return AXUIElementCopyAttributeValue(e, (__bridge CFStringRef)name, &v) == kAXErrorSuccess ? CFBridgingRelease(v) : nil;
}

static NSString *text(AXUIElementRef e, NSArray<NSString *> *names) {
	for (NSString *n in names) {
		NSString *s = value(e, n);
		if ([s isKindOfClass:NSString.class] && s.length) return [s.precomposedStringWithCanonicalMapping stringByReplacingOccurrencesOfString:@"\x1f" withString:@" "];
	}
	return @"";
}

static NSArray *said(void) { return @[ @"AXTitle", @"AXDescription", @"AXHelp" ]; }

// od_name is the name of the button, link or menu item at a point, as Accessibility tells it.
char *od_name(double x, double y) {
	@autoreleasepool {
		id all = CFBridgingRelease(AXUIElementCreateSystemWide());
		AXUIElementSetMessagingTimeout((__bridge AXUIElementRef)all, 0.4);
		AXUIElementRef hit = NULL;
		if (AXUIElementCopyElementAtPosition((__bridge AXUIElementRef)all, x, y, &hit) != kAXErrorSuccess || !hit) return strdup("");
		id e = CFBridgingRelease(hit);
		NSSet *pressed = [NSSet setWithArray:@[ @"AXButton", @"AXLink", @"AXMenuItem", @"AXMenuButton", @"AXPopUpButton", @"AXCheckBox", @"AXRadioButton", @"AXSwitch", @"AXDockItem", @"AXMenuBarItem" ]];
		for (int i = 0; e && i < 5; i++) {
			if ([pressed containsObject:value((__bridge AXUIElementRef)e, @"AXRole") ?: @""]) return strdup(text((__bridge AXUIElementRef)e, said()).UTF8String);
			e = value((__bridge AXUIElementRef)e, @"AXParent");
		}
		return strdup("");
	}
}

// od_inert is 1 when what is at a point cannot pay: a box to type in, a button of
// the window itself, or one of a toolbar outside the page.
int od_inert(double x, double y) {
	@autoreleasepool {
		id all = CFBridgingRelease(AXUIElementCreateSystemWide());
		AXUIElementSetMessagingTimeout((__bridge AXUIElementRef)all, 0.4);
		AXUIElementRef hit = NULL;
		if (AXUIElementCopyElementAtPosition((__bridge AXUIElementRef)all, x, y, &hit) != kAXErrorSuccess || !hit) return 0;
		id e = CFBridgingRelease(hit);
		if ([@[ @"AXTextField", @"AXTextArea", @"AXComboBox" ] containsObject:value((__bridge AXUIElementRef)e, @"AXRole") ?: @""]) return 1;
		if ([@[ @"AXCloseButton", @"AXMinimizeButton", @"AXZoomButton", @"AXFullScreenButton" ] containsObject:value((__bridge AXUIElementRef)e, @"AXSubrole") ?: @""]) return 1;
		BOOL toolbar = NO;
		for (int i = 0; e && i < 40; i++) {
			NSString *role = value((__bridge AXUIElementRef)e, @"AXRole") ?: @"";
			if ([role isEqualToString:@"AXWebArea"]) return 0; // a page may name its own parts a toolbar
			if ([role isEqualToString:@"AXToolbar"]) toolbar = YES;
			e = value((__bridge AXUIElementRef)e, @"AXParent");
		}
		return toolbar;
	}
}

// od_read reads the words drawn at a point, on this Mac. Many pages name nothing to Accessibility.
char *od_read(double x, double y) {
	@autoreleasepool {
		const double w = 360, h = 72;
		CGDirectDisplayID on = CGMainDisplayID();
		uint32_t found = 0;
		CGGetDisplaysWithPoint(CGPointMake(x, y), 1, &on, &found);
		CGRect box = CGRectIntersection(CGRectMake(x - w / 2, y - h / 2, w, h), CGDisplayBounds(on));
		if (CGRectIsEmpty(box)) return strdup("");
		__block CGImageRef img = NULL;
		dispatch_semaphore_t done = dispatch_semaphore_create(0);
		[SCScreenshotManager captureImageInRect:box completionHandler:^(CGImageRef i, NSError *err) {
			if (i) img = CGImageRetain(i);
			dispatch_semaphore_signal(done);
		}];
		if (dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 2 * NSEC_PER_SEC)) || !img) return strdup("");
		VNRecognizeTextRequest *r = [VNRecognizeTextRequest new];
		r.recognitionLanguages = @[ @"vi-VT", @"en-US" ];
		r.usesLanguageCorrection = NO;
		[[[VNImageRequestHandler alloc] initWithCGImage:img options:@{}] performRequests:@[ r ] error:nil];
		CGImageRelease(img);
		double px = (x - box.origin.x) / box.size.width, py = 1 - (y - box.origin.y) / box.size.height;
		NSString *best = @"";
		double near = INFINITY;
		for (VNRecognizedTextObservation *o in r.results) {
			CGRect b = CGRectInset(o.boundingBox, -40 / box.size.width, -14 / box.size.height);
			double far = fabs(CGRectGetMidY(o.boundingBox) - py) * box.size.height + fabs(CGRectGetMidX(o.boundingBox) - px) * box.size.width / 8;
			if (CGRectContainsPoint(b, CGPointMake(px, py)) && far < near) near = far, best = [o topCandidates:1].firstObject.string ?: @"";
		}
		return strdup(best.precomposedStringWithCanonicalMapping.UTF8String);
	}
}

// od_focus is role, name, the window's default button, the page's address and the window's title, with \x1f between.
char *od_focus(void) {
	__block pid_t pid;
	dispatch_sync(dispatch_get_main_queue(), ^{ pid = NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier; });
	@autoreleasepool {
		id app = CFBridgingRelease(AXUIElementCreateApplication(pid));
		AXUIElementSetMessagingTimeout((__bridge AXUIElementRef)app, 0.4);
		id e = value((__bridge AXUIElementRef)app, @"AXFocusedUIElement"), w = value((__bridge AXUIElementRef)app, @"AXFocusedWindow");
		id b = w ? value((__bridge AXUIElementRef)w, @"AXDefaultButton") : nil;
		return strdup([@[
			e ? text((__bridge AXUIElementRef)e, @[ @"AXRole" ]) : @"", e ? text((__bridge AXUIElementRef)e, said()) : @"",
			b ? text((__bridge AXUIElementRef)b, said()) : @"", w ? text((__bridge AXUIElementRef)w, @[ @"AXDocument" ]) : @"", w ? text((__bridge AXUIElementRef)w, @[ @"AXTitle" ]) : @"",
		] componentsJoinedByString:@"\x1f"].UTF8String);
	}
}
