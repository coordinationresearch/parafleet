// Fleet: the moving Dock icon (src/main/lib/fleet-dock). One half draws a picture of the day on the Dock tile, the other says
// when the pointer comes to the app's icon in the Dock.
#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>
#import <ImageIO/ImageIO.h>
#import <QuartzCore/QuartzCore.h>
#include <node_api.h>

#define FADE_FRAME (1.0 / 30)
// The icon's shape fills 824 of its 1024, so a frame, which is that shape alone, is drawn this share in from each edge.
#define FRAME_INSET (100.0 / 1024)
// The frames kept while the icon moves. Two neighbours are on screen at a time.
#define KEPT_FRAMES 4

// MARK: The tile

@interface FleetDockView : NSView
- (void)show:(id)picture fade:(double)seconds;
@property(readonly) BOOL fading, earlier;
@property(readonly) id picture, before;
@end

@implementation FleetDockView {
  double _began, _seconds;
}
- (BOOL)earlier { return _before && CACurrentMediaTime() < _began + _seconds / 2; }
- (BOOL)fading { return _before && CACurrentMediaTime() < _began + _seconds; }
- (void)show:(id)picture fade:(double)seconds {
  _before = seconds > 0 ? _picture : nil;
  _began = CACurrentMediaTime();
  _seconds = seconds;
  _picture = picture;
}
// The old picture at what's left and the new one added at the rest, so the soft edge keeps its own alpha all the way.
- (void)drawRect:(NSRect)dirty {
  CGContextRef context = NSGraphicsContext.currentContext.CGContext;
  CGRect bounds = CGRectInset(self.bounds, self.bounds.size.width * FRAME_INSET, self.bounds.size.height * FRAME_INSET);
  CGContextSetInterpolationQuality(context, kCGInterpolationHigh);
  if (!self.fading) {
    _before = nil;
    CGContextDrawImage(context, bounds, (__bridge CGImageRef)_picture);
    return;
  }
  double t = (CACurrentMediaTime() - _began) / _seconds, share = t * t * (3 - 2 * t);
  CGContextBeginTransparencyLayer(context, NULL);
  CGContextSetAlpha(context, 1 - share);
  CGContextDrawImage(context, bounds, (__bridge CGImageRef)_before);
  CGContextSetBlendMode(context, kCGBlendModePlusLighter);
  CGContextSetAlpha(context, share);
  CGContextDrawImage(context, bounds, (__bridge CGImageRef)_picture);
  CGContextEndTransparencyLayer(context);
}
@end

static CGColorSpaceRef frameSpace(void) {
  static CGColorSpaceRef space;
  static dispatch_once_t once;
  dispatch_once(&once, ^{ space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB); });
  return space;
}

static CGImageRef newImageAt(NSString *path) {
  CGImageSourceRef from = CGImageSourceCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:path], NULL);
  if (!from) return NULL;
  CGImageRef image = CGImageSourceCreateImageAtIndex(from, 0, (__bridge CFDictionaryRef) @{(id)kCGImageSourceShouldCacheImmediately : @YES});
  CFRelease(from);
  return image;
}

// A file's pixels at the mask's size, opaque sRGB, four bytes each. nil when it doesn't read.
static NSData *pixelsAt(NSString *path, NSUInteger side) {
  CGImageRef image = newImageAt(path);
  if (!image) return nil;
  NSMutableData *pixels = [NSMutableData dataWithLength:side * side * 4];
  CGContextRef context = CGBitmapContextCreate(pixels.mutableBytes, side, side, 8, side * 4, frameSpace(), (CGBitmapInfo)kCGImageAlphaNoneSkipLast);
  if (context) CGContextDrawImage(context, CGRectMake(0, 0, side, side), image);
  CGImageRelease(image);
  if (!context) return nil;
  CGContextRelease(context);
  return pixels;
}

// Only tileQueue reads or writes these.
static dispatch_queue_t tileQueue;
static NSData *maskPixels;
static NSMutableArray<NSArray *> *keptFrames;

// The mask's bytes as the file holds them, one a pixel, since a color match would move its edge.
static NSData *maskAt(NSString *path) {
  if (maskPixels) return maskPixels;
  CGImageRef image = newImageAt(path);
  if (!image) return nil;
  size_t side = CGImageGetWidth(image), row = CGImageGetBytesPerRow(image);
  NSData *raw = CGImageGetHeight(image) == side && CGImageGetBitsPerPixel(image) == 8
      ? CFBridgingRelease(CGDataProviderCopyData(CGImageGetDataProvider(image))) : nil;
  CGImageRelease(image);
  if (!side || raw.length < row * (side - 1) + side) return nil;
  NSMutableData *mask = [NSMutableData dataWithLength:side * side];
  for (size_t y = 0; y < side; y++) memcpy((uint8_t *)mask.mutableBytes + y * side, (const uint8_t *)raw.bytes + y * row, side);
  return maskPixels = mask;
}

static NSData *frameAt(NSString *path, NSUInteger side) {
  for (NSArray *kept in keptFrames) if ([kept[0] isEqual:path]) return kept[1];
  NSData *pixels = pixelsAt(path, side);
  if (!pixels) return nil;
  if (!keptFrames) keptFrames = [NSMutableArray array];
  [keptFrames addObject:@[ [path copy], pixels ]];
  if (keptFrames.count > KEPT_FRAMES) [keptFrames removeObjectAtIndex:0];
  return pixels;
}

// A frame, or that share of the way from one to the next, cut to the icon's shape. nil, with the file's name, when one doesn't read.
static id iconOf(NSString *first, NSString *second, double share, NSString *maskPath, NSString **missing) {
  NSData *mask = maskAt(maskPath);
  NSUInteger side = (NSUInteger)sqrt(mask.length);
  NSData *one = mask ? frameAt(first, side) : nil, *two = one && second ? frameAt(second, side) : nil;
  if (!one || (second && !two)) {
    *missing = (!mask ? maskPath : !one ? first : second).lastPathComponent;
    return nil;
  }
  CGContextRef context = CGBitmapContextCreate(NULL, side, side, 8, side * 4, frameSpace(), (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
  if (!context) { *missing = first.lastPathComponent; return nil; }
  const uint8_t *a = one.bytes, *b = two ? two.bytes : a, *m = mask.bytes;
  uint8_t *out = CGBitmapContextGetData(context);
  unsigned to = two ? (unsigned)lround(fmin(1, fmax(0, share)) * 255) : 0, from = 255 - to;
  for (NSUInteger i = 0; i < side * side; i++, a += 4, b += 4, out += 4) {
    for (int c = 0; c < 3; c++) out[c] = (uint8_t)(((a[c] * from + b[c] * to) * m[i] + 32512) / 65025);
    out[3] = m[i];
  }
  id image = CFBridgingRelease(CGBitmapContextCreateImage(context));
  CGContextRelease(context);
  return image;
}

// Main thread from here to the end of the tile.
static NSTimer *fadeTimer;
// A frame still being drawn when the tile was cleared must not cover the still icon.
static NSUInteger clears;
static id restPicture;
static NSMutableDictionary<NSNumber *, id> *readyPictures;
static int shownTick;

static FleetDockView *dockView(void) {
  NSView *view = NSApp.dockTile.contentView;
  return [view isKindOfClass:FleetDockView.class] ? (FleetDockView *)view : nil;
}

static void put(id icon, double seconds) {
  NSDockTile *tile = NSApp.dockTile;
  FleetDockView *view = dockView();
  if (!view) {
    view = [[FleetDockView alloc] initWithFrame:NSMakeRect(0, 0, tile.size.width, tile.size.height)];
    seconds = 0;
  }
  [fadeTimer invalidate];
  fadeTimer = nil;
  [view show:icon fade:seconds];
  if (tile.contentView != view) tile.contentView = view;
  [tile display];
  if (seconds <= 0) return;
  fadeTimer = [NSTimer timerWithTimeInterval:FADE_FRAME repeats:YES block:^(NSTimer *timer) {
    if (!view.fading) [timer invalidate];
    [tile display];
  }];
  [NSRunLoop.mainRunLoop addTimer:fadeTimer forMode:NSRunLoopCommonModes];
}

// Back to the still icon the app set.
static void clearTile(void) {
  clears++;
  restPicture = readyPictures = nil;
  [fadeTimer invalidate];
  fadeTimer = nil;
  if (!dockView()) return;
  NSApp.dockTile.contentView = nil;
  [NSApp.dockTile display];
}

// 0 starts a turn: it stops a fade on the nearer picture, and answers 1 for the old one. A tick shows the newest picture ready by
// then and answers the tick of the one on screen. A negative tick puts the first picture back at once.
static int turnTile(int tick) {
  FleetDockView *view = dockView();
  if (!tick) {
    if (!view) return 0;
    BOOL earlier = view.earlier;
    restPicture = earlier ? view.before : view.picture;
    shownTick = 0;
    readyPictures = [NSMutableDictionary dictionary];
    put(restPicture, 0);
    return earlier;
  }
  if (!restPicture) return 0;
  if (tick < 0) {
    put(restPicture, 0);
    restPicture = readyPictures = nil;
    dispatch_async(tileQueue, ^{ keptFrames = nil; });
    return 0;
  }
  int due = 0;
  for (NSNumber *key in readyPictures) if (key.intValue <= tick) due = MAX(due, key.intValue);
  if (!due) return shownTick;
  id frame = readyPictures[@(due)];
  for (NSNumber *key in readyPictures.allKeys) if (key.intValue <= due) [readyPictures removeObjectForKey:key];
  shownTick = due;
  put(frame, 0);
  return due;
}

// MARK: The Dock's own list, for the pointer

// The Dock selects the item it labels and magnifies, even when it hides or moves. Every Dock read runs on hoverQueue with a
// quarter-second timeout, since a copied element otherwise waits about six seconds on a busy Dock.
static id dockRead(id element, CFStringRef attribute) {
  AXUIElementRef item = (__bridge AXUIElementRef)element;
  CFTypeRef value = NULL;
  AXUIElementSetMessagingTimeout(item, 0.25);
  return AXUIElementCopyAttributeValue(item, attribute, &value) == kAXErrorSuccess ? CFBridgingRelease(value) : nil;
}

static NSURL *plainURL(NSURL *url) {
  return [url isKindOfClass:NSURL.class] ? url.URLByResolvingSymlinksInPath.URLByStandardizingPath : nil;
}

// The Dock can repeat a selection on the way out and then clear it silently, so a selected app counts only while the pointer is
// near its icon, the strip out to the screen's edge included.
static BOOL dockHolds(id list, NSURL *own, BOOL *unread) {
  NSArray *selection = dockRead(list, kAXSelectedChildrenAttribute);
  id item = [selection isKindOfClass:NSArray.class] ? selection.firstObject : nil;
  if (!item || ![dockRead(item, kAXSubroleAttribute) isEqual:@"AXApplicationDockItem"] ||
      ![plainURL(dockRead(item, kAXURLAttribute)) isEqual:own]) return NO;
  id p = dockRead(item, kAXPositionAttribute), s = dockRead(item, kAXSizeAttribute);
  CGRect frame;
  if (!p || !s || CFGetTypeID((__bridge CFTypeRef)p) != AXValueGetTypeID() || CFGetTypeID((__bridge CFTypeRef)s) != AXValueGetTypeID() ||
      !AXValueGetValue((__bridge AXValueRef)p, kAXValueCGPointType, &frame.origin) ||
      !AXValueGetValue((__bridge AXValueRef)s, kAXValueCGSizeType, &frame.size)) { *unread = YES; return NO; }
  CGEventRef event = CGEventCreate(NULL);
  if (!event) { *unread = YES; return NO; }
  CGPoint point = CGEventGetLocation(event);
  CFRelease(event);
  return CGRectContainsPoint(CGRectInset(frame, -frame.size.width / 2, -frame.size.height / 2), point);
}

// Only main owns the Node callback. An old watch can neither call it after it stops nor post into its replacement.
static napi_threadsafe_function hoverCall;
static dispatch_queue_t hoverQueue;
static NSUInteger hoverGeneration;

// Only hoverQueue touches these.
static NSUInteger watching;
static id dockObserver, dockList;
static NSURL *ownBundle;
static dispatch_source_t dockExit, dockPoll, dockRetry;
static BOOL dockInside;
// The look that waits to confirm an arrival or read a place again, and whether a first reading found the pointer on the icon.
static NSUInteger dockSecond, dockLooks;
static BOOL dockSeen;
static void dockForget(void) { dockSecond = 0; dockSeen = NO; }

static void dockLook(void);
static void dockAttach(void);

static void dockSelected(BOOL inside) {
  if (inside == dockInside) return;
  dockInside = inside;
  if (dockPoll) { dispatch_source_cancel(dockPoll); dockPoll = nil; }
  if (inside) {
    dockPoll = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, hoverQueue);
    dispatch_source_set_timer(dockPoll, dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC / 4), NSEC_PER_SEC / 4, 50 * NSEC_PER_MSEC);
    dispatch_source_set_event_handler(dockPoll, ^{ if (dockInside) dockLook(); });
    dispatch_resume(dockPoll);
  }
  if (!watching) return;
  NSUInteger generation = watching;
  dispatch_async(dispatch_get_main_queue(), ^{
    if (generation == hoverGeneration && hoverCall) napi_call_threadsafe_function(hoverCall, inside ? (void *)1 : NULL, 0);
  });
}

// An arrival counts only when a second look 60 ms later says the same: as the pointer leaves, one reading of where it is can come
// back old, which played a turn over a hiding Dock. A reading off the icon drops the look that waits, and only one ever waits. A
// place that can't be read changes nothing, and is read again.
static void dockLookAt(BOOL timed) {
  if (timed) dockSecond = 0;
  if (!dockList) return;
  BOOL unread = NO, now = dockHolds(dockList, ownBundle, &unread);
  if (unread && dockInside) return;
  if (!unread && (!now || dockInside || (timed && dockSeen))) { dockForget(); dockSelected(now); return; }
  // The two looks are one after the other: a place that couldn't be read between them starts the wait over.
  if (unread) dockSeen = NO;
  if (now && !dockSeen) { dockForget(); dockSeen = YES; }
  if (dockSecond) return;
  NSUInteger look = dockSecond = ++dockLooks;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 60 * NSEC_PER_MSEC), hoverQueue, ^{ if (look == dockSecond) dockLookAt(YES); });
}

static void dockLook(void) { dockLookAt(NO); }

// The observer is kept through the hop to the queue, so a new one can't take its address before the check.
static void dockNotice(AXObserverRef observer, AXUIElementRef element, CFStringRef name, void *unused) {
  id sender = (__bridge id)observer;
  dispatch_async(hoverQueue, ^{ if (sender == dockObserver) dockLook(); });
}

static void dockDetach(void) {
  if (dockObserver) {
    AXObserverRef observer = (__bridge AXObserverRef)dockObserver;
    CFRunLoopRemoveSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(observer), kCFRunLoopCommonModes);
    AXObserverRemoveNotification(observer, (__bridge AXUIElementRef)dockList, kAXSelectedChildrenChangedNotification);
    dockObserver = dockList = nil;
  }
  if (dockExit) { dispatch_source_cancel(dockExit); dockExit = nil; }
  if (dockRetry) { dispatch_source_cancel(dockRetry); dockRetry = nil; }
  dockForget();
  dockSelected(NO);
}

// The Dock sometimes restarts, and the new one may take a moment to list its items.
static void dockAgain(void) {
  dockDetach();
  dockRetry = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, hoverQueue);
  dispatch_source_set_timer(dockRetry, dispatch_time(DISPATCH_TIME_NOW, 2 * NSEC_PER_SEC), DISPATCH_TIME_FOREVER, 0);
  dispatch_source_set_event_handler(dockRetry, ^{ dockDetach(); dockAttach(); });
  dispatch_resume(dockRetry);
}

static void dockAttach(void) {
  pid_t pid = [NSRunningApplication runningApplicationsWithBundleIdentifier:@"com.apple.dock"].firstObject.processIdentifier;
  if (pid <= 0) { dockAgain(); return; }
  id app = CFBridgingRelease(AXUIElementCreateApplication(pid));
  NSArray *children = dockRead(app, kAXChildrenAttribute);
  if (![children isKindOfClass:NSArray.class]) { dockAgain(); return; }
  for (id list in children) {
    if (![dockRead(list, kAXRoleAttribute) isEqual:(__bridge NSString *)kAXListRole]) continue;
    AXObserverRef observer = NULL;
    if (AXObserverCreate(pid, dockNotice, &observer) != kAXErrorSuccess) break;
    dockObserver = CFBridgingRelease(observer);
    if (AXObserverAddNotification(observer, (__bridge AXUIElementRef)list, kAXSelectedChildrenChangedNotification, NULL) != kAXErrorSuccess) {
      dockObserver = nil;
      break;
    }
    dockList = list;
    CFRunLoopAddSource(CFRunLoopGetMain(), AXObserverGetRunLoopSource(observer), kCFRunLoopCommonModes);
    dockExit = dispatch_source_create(DISPATCH_SOURCE_TYPE_PROC, pid, DISPATCH_PROC_EXIT, hoverQueue);
    if (!dockExit) break;
    dispatch_source_set_event_handler(dockExit, ^{ dockAgain(); });
    dispatch_resume(dockExit);
    dockLook();
    return;
  }
  dockAgain();
}

static void hoverStop(void) {
  ++hoverGeneration;
  dispatch_async(hoverQueue, ^{ watching = 0; dockDetach(); });
  if (hoverCall) napi_release_threadsafe_function(hoverCall, napi_tsfn_abort);
  hoverCall = NULL;
}

// MARK: What the app calls

static napi_threadsafe_function drawnCall;
static BOOL over;

typedef struct { uint32_t number; CFStringRef failure; } Drawn;

static void sayDrawn(napi_env env, napi_value callback, void *context, void *data) {
  Drawn *drawn = data;
  if (env && callback) {
    napi_value self, argv[2];
    napi_get_undefined(env, &self);
    napi_create_uint32(env, drawn->number, &argv[0]);
    if (drawn->failure) napi_create_string_utf8(env, ((__bridge NSString *)drawn->failure).UTF8String, NAPI_AUTO_LENGTH, &argv[1]);
    else napi_get_null(env, &argv[1]);
    napi_call_function(env, self, callback, 2, argv, NULL);
  }
  if (drawn->failure) CFRelease(drawn->failure);
  free(drawn);
}

static void sayHover(napi_env env, napi_value callback, void *context, void *data) {
  if (!env || !callback) return;
  napi_value self, inside;
  napi_get_undefined(env, &self);
  napi_get_boolean(env, data != NULL, &inside);
  napi_call_function(env, self, callback, 1, &inside, NULL);
}

static napi_threadsafe_function newCall(napi_env env, napi_value callback, const char *label, napi_threadsafe_function_call_js say) {
  napi_value name;
  napi_threadsafe_function call = NULL;
  napi_create_string_utf8(env, label, NAPI_AUTO_LENGTH, &name);
  if (napi_create_threadsafe_function(env, callback, NULL, name, 0, 1, NULL, NULL, NULL, say, &call) != napi_ok) return NULL;
  napi_unref_threadsafe_function(env, call);
  return call;
}

// Node ends before the main queue does at quit, and closes its own callbacks as it goes.
static void teardown(void *unused) {
  over = YES;
  drawnCall = hoverCall = NULL;
  hoverStop();
  dispatch_sync(hoverQueue, ^{});
}

static BOOL isFunction(napi_env env, napi_value value) {
  napi_valuetype type = napi_undefined;
  return napi_typeof(env, value, &type) == napi_ok && type == napi_function;
}

static NSString *stringOf(napi_env env, napi_value value) {
  char text[4096] = {0};
  size_t length = 0;
  return napi_get_value_string_utf8(env, value, text, sizeof(text), &length) == napi_ok ? @(text) : nil;
}

static napi_value answer(napi_env env, bool done) {
  napi_value result;
  napi_get_boolean(env, done, &result);
  return result;
}

// onDrawn(listener): listener(number, failure or null) hears how each draw went.
static napi_value OnDrawn(napi_env env, napi_callback_info info) {
  size_t argc = 1;
  napi_value argv[1];
  if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc != 1 || !isFunction(env, argv[0])) return answer(env, false);
  if (drawnCall) napi_release_threadsafe_function(drawnCall, napi_tsfn_abort);
  drawnCall = newCall(env, argv[0], "fleetDockDrawn", sayDrawn);
  return answer(env, drawnCall != NULL);
}

// draw(number, mask, first, second or null, share, fade, tick): read off the main thread, so the Dock changes a moment later. With a tick
// the picture waits for turn(); with none it shows as soon as it's ready, fading over `fade` seconds from the one before.
static napi_value Draw(napi_env env, napi_callback_info info) {
  size_t argc = 7;
  napi_value argv[7];
  uint32_t number = 0;
  int32_t tick = 0;
  double share = 0, fade = 0;
  if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc != 7 || !drawnCall ||
      napi_get_value_uint32(env, argv[0], &number) != napi_ok || napi_get_value_double(env, argv[4], &share) != napi_ok ||
      napi_get_value_double(env, argv[5], &fade) != napi_ok || napi_get_value_int32(env, argv[6], &tick) != napi_ok) return answer(env, false);
  NSString *mask = stringOf(env, argv[1]), *first = stringOf(env, argv[2]), *second = stringOf(env, argv[3]);
  if (!mask || !first) return answer(env, false);
  NSUInteger cleared = clears;
  __weak NSDictionary *turn = readyPictures;
  // A turn's pictures are wanted now. One for a new five minutes can wait its turn.
  dispatch_async(tileQueue, dispatch_block_create_with_qos_class(DISPATCH_BLOCK_ENFORCE_QOS_CLASS, tick ? QOS_CLASS_USER_INITIATED : QOS_CLASS_UTILITY, 0, ^{
    @autoreleasepool {
      NSString *missing = nil;
      id icon = iconOf(first, second, share, mask, &missing);
      // At rest the picture on the tile is all there is, and after a failure the next try reads fresh files.
      if (!icon || !tick) keptFrames = nil;
      if (!icon) maskPixels = nil;
      dispatch_async(dispatch_get_main_queue(), ^{
        if (icon && cleared == clears) {
          if (!tick) put(icon, fade);
          else if (tick > shownTick && turn == readyPictures) readyPictures[@(tick)] = icon;
        }
        if (over || !drawnCall) return;
        Drawn *drawn = malloc(sizeof *drawn);
        *drawn = (Drawn){number, missing ? CFBridgingRetain([missing stringByAppendingString:@" didn't read"]) : NULL};
        if (napi_call_threadsafe_function(drawnCall, drawn, napi_tsfn_nonblocking) == napi_ok) return;
        if (drawn->failure) CFRelease(drawn->failure);
        free(drawn);
      });
    }
  }));
  return answer(env, true);
}

static napi_value Turn(napi_env env, napi_callback_info info) {
  size_t argc = 1;
  napi_value argv[1], result;
  int32_t tick = 0, shown = 0;
  if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) == napi_ok && argc == 1 && napi_get_value_int32(env, argv[0], &tick) == napi_ok)
    shown = turnTile(tick);
  napi_create_int32(env, shown, &result);
  return result;
}

static napi_value Clear(napi_env env, napi_callback_info info) {
  clearTile();
  return answer(env, true);
}

// watch(listener or null): listener(inside) as the pointer comes to the app's Dock icon and leaves it. False without Accessibility,
// which this never asks for.
static napi_value Watch(napi_env env, napi_callback_info info) {
  size_t argc = 1;
  napi_value argv[1];
  if (napi_get_cb_info(env, info, &argc, argv, NULL, NULL) != napi_ok || argc != 1) return answer(env, false);
  hoverStop();
  if (!isFunction(env, argv[0])) return answer(env, true);
  if (!AXIsProcessTrusted() || !(hoverCall = newCall(env, argv[0], "fleetDockHover", sayHover))) return answer(env, false);
  NSUInteger generation = hoverGeneration;
  dispatch_async(hoverQueue, ^{
    watching = generation;
    if (!ownBundle) ownBundle = plainURL(NSBundle.mainBundle.bundleURL);
    dockAttach();
  });
  return answer(env, true);
}

// The Mac's time zone now, since Node keeps the one it started with.
static napi_value TimeZone(napi_env env, napi_callback_info info) {
  [NSTimeZone resetSystemTimeZone];
  napi_value result;
  napi_create_string_utf8(env, NSTimeZone.systemTimeZone.name.UTF8String, NAPI_AUTO_LENGTH, &result);
  return result;
}

static napi_value Init(napi_env env, napi_value exports) {
  tileQueue = dispatch_queue_create("fleet.dock-tile", DISPATCH_QUEUE_SERIAL);
  hoverQueue = dispatch_queue_create("fleet.dock-hover", DISPATCH_QUEUE_SERIAL);
  napi_add_env_cleanup_hook(env, teardown, NULL);
  napi_property_descriptor calls[] = {
      {"onDrawn", NULL, OnDrawn, NULL, NULL, NULL, napi_enumerable, NULL}, {"draw", NULL, Draw, NULL, NULL, NULL, napi_enumerable, NULL},
      {"turn", NULL, Turn, NULL, NULL, NULL, napi_enumerable, NULL},       {"clear", NULL, Clear, NULL, NULL, NULL, napi_enumerable, NULL},
      {"watch", NULL, Watch, NULL, NULL, NULL, napi_enumerable, NULL},     {"timeZone", NULL, TimeZone, NULL, NULL, NULL, napi_enumerable, NULL},
  };
  napi_define_properties(env, exports, sizeof calls / sizeof *calls, calls);
  return exports;
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, Init)
