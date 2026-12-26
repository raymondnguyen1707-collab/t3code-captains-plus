#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>

void od_app_run(void) {
	[NSApplication sharedApplication];
	NSApp.activationPolicy = NSApplicationActivationPolicyAccessory;
	[NSApp run];
}

// od_allowed is 1 for Screen Recording plus 2 for Accessibility. A missing one is asked for.
int od_allowed(void) {
	int n = CGPreflightScreenCaptureAccess() ? 1 : 0;
	if (!n) CGRequestScreenCaptureAccess();
	if (AXIsProcessTrustedWithOptions((__bridge CFDictionaryRef)@{(__bridge NSString *)kAXTrustedCheckOptionPrompt: @YES})) n |= 2;
	return n;
}
