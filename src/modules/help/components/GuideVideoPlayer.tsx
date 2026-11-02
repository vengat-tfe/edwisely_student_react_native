// Walkthrough video for a feature guide — sits between the guide's header and its body.
//
// Four rules from the web build, each learned the hard way:
//  - The thumbnail is an ordinary image layered OVER the video until playback starts.
//    A player "poster" loses to the decoded first frame once the player pre-buffers, so
//    a designed thumbnail that differs from frame 0 would silently disappear.
//  - The player is prepared as soon as the guide opens, so play resumes from a warm
//    buffer — except on a metered connection, where only the tap starts the download.
//  - The scrubber shows played / buffered / remaining, so a user can tell whether a
//    seek ahead will stall; a spinner covers a mid-playback stall.
//  - No custom chunk fetching: the platform player already streams byte ranges.
import NetInfo from '@react-native-community/netinfo';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Skeleton, Touchable } from '@core/components';

import type { GuideMedia, GuideVideo } from '../services/guideMedia';
import { FONTS, PRIMARY, T } from '../theme';

const fmt = (secs: number): string => {
  const s = Math.max(0, Math.floor(secs || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const Glyph = ({
  d,
  size = 16,
  fill,
}: {
  d: string;
  size?: number;
  fill?: boolean;
}): JSX.Element => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill ? '#FFFFFF' : 'none'}
    stroke="#FFFFFF"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <Path d={d} />
  </Svg>
);
const PLAY = 'M7 4l13 8-13 8V4z';
const PAUSE = 'M7 4h3v16H7zM14 4h3v16h-3z';
const SOUND = 'M4 9v6h4l5 4V5L8 9H4zM16 9a4 4 0 0 1 0 6';
const MUTED = 'M4 9v6h4l5 4V5L8 9H4zM17 9l4 6M21 9l-4 6';
const EXPAND = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';

export const GuideVideoPlayer = ({ media }: { media: GuideMedia }): JSX.Element => {
  // A guide recorded in parts carries several videos; the uploader's file names are the tab
  // labels. Older index entries predate `videos`, so fall back to the single `video`.
  const videos: GuideVideo[] =
    media.videos?.length > 0 ? media.videos : [{ url: media.video, title: '' }];
  const [partIndex, setPartIndex] = useState(0);
  const activeUrl = videos[Math.min(partIndex, videos.length - 1)]?.url ?? media.video;
  // Created empty: the source is attached once we know whether to pre-buffer.
  const player = useVideoPlayer(null, (p) => {
    p.timeUpdateEventInterval = 0.25;
  });
  const viewRef = useRef<VideoView>(null);
  // Play was tapped but frames haven't arrived yet — the spinner covers that gap.
  const [pending, setPending] = useState(false);
  const [started, setStarted] = useState(false);
  const [trackW, setTrackW] = useState(0);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  // Our control bar lives outside the video, so fullscreen has to bring the platform's
  // own controls back — otherwise fullscreen has no pause, seek or way out.
  const [fullscreen, setFullscreen] = useState(false);
  // Fullscreen is opened only AFTER native controls are switched on: Android's fullscreen
  // player copies the controls setting at the moment it opens, so opening it in the same
  // tap left it with no controls and no way out (the app had to be force-closed).
  const [fsRequested, setFsRequested] = useState(false);

  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const { muted } = useEvent(player, 'mutedChange', { muted: player.muted });
  const time = useEvent(player, 'timeUpdate', {
    currentTime: 0,
    bufferedPosition: 0,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
  });
  // Length comes from the player's own load event, not from reading `player.duration`
  // during render. Switching back to a part that is already buffered fires no status
  // change, so nothing re-rendered and the clock kept showing the PREVIOUS part's
  // length against the new part's tab. `sourceLoad` reports the new length the moment
  // the item is ready.
  const [duration, setDuration] = useState(0);
  // True from the tab tap until the new part's first frame is ready. The stage keeps
  // showing the PREVIOUS part until then, so a skeleton covers it.
  const [swapping, setSwapping] = useState(false);
  const [stageH, setStageH] = useState(0);
  // Each switch attaches the item twice (the pre-buffer and the deferred swap), so a
  // load for the part we just LEFT can still report after the tab has changed. Taking
  // it would stamp that part's length under the new tab. Only the source we are
  // actually showing counts.
  const activeUrlRef = useRef(activeUrl);
  activeUrlRef.current = activeUrl;
  useEventListener(player, 'sourceLoad', ({ videoSource, duration: loaded }) => {
    const uri =
      typeof videoSource === 'string'
        ? videoSource
        : videoSource !== null && typeof videoSource === 'object'
          ? videoSource.uri
          : undefined;
    if (uri !== undefined && uri !== activeUrlRef.current) return;
    setDuration(loaded || 0);
    setSwapping(false);
  });
  // One load per video, shared by the pre-buffer and a play tap that beats it.
  //
  // The synchronous `replace` on purpose. `replaceAsync` resolves WITHOUT attaching the
  // video when its load task is cancelled, and a play() right after it then sits on
  // "no item to play" — the button did nothing. `replace` attaches the item every time
  // (the asset itself still loads off the main thread); its deprecation warning is noise.
  const loadedRef = useRef(false);
  const load = (): void => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    player.replace({ uri: activeUrl }, true);
  };

  // Warm the buffer while the user reads the header — unless the connection is metered.
  useEffect(() => {
    let cancelled = false;
    void NetInfo.fetch().then((s) => {
      if (!cancelled && !s.details?.isConnectionExpensive) load();
    });
    return () => {
      cancelled = true;
    };
    // Runs once per video; `load` attaches the source only once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUrl]);

  // Switching part is a new video: drop the one-load latch and put the card back in its
  // pre-play state so the thumbnail and play button return rather than a frozen last frame.
  const firstPartRef = useRef(activeUrl);
  useEffect(() => {
    if (firstPartRef.current === activeUrl) return;
    firstPartRef.current = activeUrl;
    loadedRef.current = false;
    setStarted(false);
    setPending(false);
    // A drag from the previous part is meaningless now, and so is its length.
    setDragRatio(null);
    setDuration(0);
    // Swap the video only AFTER the new tab has been painted.
    //
    // Attaching an item, pausing and seeking are synchronous calls into the native
    // player, and React runs this effect before the frame is drawn — so doing the swap
    // here held the pill on its pressed style for about 0.7s after the finger lifted
    // and the tap read as ignored. Measured on a 0.4s press: 1.13s pressed-to-selected
    // with the swap inline, one frame with it deferred. A frame is invisible for the
    // video and the difference between "stuck" and "instant" for the tab.
    const swap = requestAnimationFrame(() => {
      // Land PAUSED on the new part. `replace` keeps whatever the player was doing, so
      // switching mid-playback used to carry straight on into the next part — audio for
      // a video the student had not asked to watch. Pause first, then attach, and the
      // card comes back to its thumbnail and play button.
      player.pause();
      // This IS the load for the new part; stop the pre-buffer repeating it.
      loadedRef.current = true;
      player.replace({ uri: activeUrl }, true);
      player.currentTime = 0;
    });
    return () => cancelAnimationFrame(swap);
    // `player` is stable for the component's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUrl]);

  useEffect(() => {
    if (!fsRequested || !fullscreen) return;
    // One frame so the new `nativeControls` prop reaches the native view first. The
    // request is cleared inside the callback — clearing it here would re-run this effect
    // and its cleanup would cancel the frame before fullscreen ever opened.
    const id = requestAnimationFrame(() => {
      setFsRequested(false);
      void viewRef.current?.enterFullscreen();
    });
    return () => cancelAnimationFrame(id);
  }, [fsRequested, fullscreen]);

  useEffect(() => {
    if (status === 'error') setSwapping(false);
  }, [status]);

  useEffect(() => {
    // Not while a swap is in flight: the pause is deferred by a frame, so the OLD part
    // is still playing here and marking it started would pull the cover off the stage
    // and show that part's frame under the new part's tab.
    if (isPlaying && !swapping) {
      setStarted(true);
      setPending(false);
    }
  }, [isPlaying, swapping]);

  // At the end, leave fullscreen and go back to the thumbnail and play button, ready to
  // watch again — rather than parking on the last (often black) frame.
  useEventListener(player, 'playToEnd', () => {
    void viewRef.current?.exitFullscreen().catch(() => undefined);
    player.pause();
    player.currentTime = 0;
    setStarted(false);
  });

  const toggle = (): void => {
    if (player.playing) {
      player.pause();
      return;
    }
    setPending(true);
    load();
    player.play();
  };

  // While a switch is pending, the player's own numbers still describe the PREVIOUS part,
  // so they are held at zero rather than shown as if they were the new one's.

  const ratioAt = (x: number): number => (trackW > 0 ? Math.min(1, Math.max(0, x / trackW)) : 0);
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => duration > 0,
    onMoveShouldSetPanResponder: () => duration > 0,
    onPanResponderGrant: (e) => setDragRatio(ratioAt(e.nativeEvent.locationX)),
    onPanResponderMove: (e) => setDragRatio(ratioAt(e.nativeEvent.locationX)),
    onPanResponderRelease: (e) => {
      player.currentTime = ratioAt(e.nativeEvent.locationX) * duration;
      setDragRatio(null);
    },
    onPanResponderTerminate: () => setDragRatio(null),
  });

  const played = dragRatio ?? (duration > 0 ? time.currentTime / duration : 0);
  const buffered = duration > 0 && time.bufferedPosition > 0 ? time.bufferedPosition / duration : 0;
  // Stalled = asked to play, but the player is waiting on data.
  const stalled = started && status === 'loading';

  const tabs =
    videos.length > 1 ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.partRow}
      >
        {videos.map((v, i) => {
          const on = i === partIndex;
          return (
            <Touchable
              key={v.url}
              style={[styles.partTab, on && styles.partTabOn]}
              // Touchable dims what you hold to 0.6, which on these pills reads as the
              // tab going pale and losing its label rather than as feedback. Its
              // pressedStyle is applied after the dim, so an explicit opacity cancels
              // it: the pill simply turns blue when the finger lifts.
              pressedStyle={styles.partTabPressed}
              onPress={() => {
                // Raise the cover HERE, not in the switch effect: an effect runs after
                // the render it belongs to, so the tab turned blue one frame before the
                // stage was covered and that frame still showed the previous part.
                if (v.url !== activeUrl) setSwapping(true);
                setPartIndex(i);
              }}
            >
              <Text style={[styles.partTabText, on && styles.partTabTextOn]} numberOfLines={1}>
                {v.title || `Part ${i + 1}`}
              </Text>
            </Touchable>
          );
        })}
      </ScrollView>
    ) : null;

  return (
    <>
      {tabs}
      <View style={styles.card}>
        <View
          style={styles.stage}
          onLayout={(e: LayoutChangeEvent) => setStageH(Math.round(e.nativeEvent.layout.height))}
        >
          <VideoView
            ref={viewRef}
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            nativeControls={fullscreen}
            allowsFullscreen
            onFullscreenEnter={() => setFullscreen(true)}
            onFullscreenExit={() => setFullscreen(false)}
          />
          {/* The designed thumbnail, as a real image on top — never the player's poster. */}
          {!started ? (
            <View style={StyleSheet.absoluteFill}>
              {media.poster ? (
                <Image
                  source={{ uri: media.poster }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                />
              ) : null}
              <Touchable
                style={styles.bigPlayHit}
                onPress={toggle}
                accessibilityLabel="Play walkthrough video"
              >
                <View style={styles.bigPlay}>
                  <Glyph d={PLAY} size={22} fill />
                </View>
              </Touchable>
            </View>
          ) : null}
          {swapping && stageH > 0 ? (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <Skeleton width="100%" height={stageH} radius={0} color={T.line} />
            </View>
          ) : null}
          {(stalled || pending) && status !== 'error' ? (
            <View style={styles.spinner} pointerEvents="none">
              <ActivityIndicator color="#FFFFFF" />
            </View>
          ) : null}
          {status === 'error' ? (
            <View style={styles.spinner} pointerEvents="none">
              <Text style={styles.errText}>Video unavailable right now</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.bar}>
          <Touchable onPress={toggle} hitSlop={8} accessibilityLabel={isPlaying ? 'Pause' : 'Play'}>
            <Glyph d={isPlaying ? PAUSE : PLAY} fill={!isPlaying} />
          </Touchable>
          <Text style={styles.time}>
            {fmt(played * duration)} / {fmt(duration)}
          </Text>
          <View
            style={styles.trackHit}
            onLayout={(e: LayoutChangeEvent) => setTrackW(e.nativeEvent.layout.width)}
            {...pan.panHandlers}
          >
            <View style={styles.track} pointerEvents="none">
              <View style={[styles.buffered, { width: `${buffered * 100}%` }]} />
              <View style={[styles.played, { width: `${played * 100}%` }]} />
            </View>
            <View
              pointerEvents="none"
              style={[styles.knob, { left: Math.max(0, played * trackW - 6) }]}
            />
          </View>
          <Touchable
            onPress={() => {
              player.muted = !player.muted;
            }}
            hitSlop={8}
            accessibilityLabel={muted ? 'Unmute' : 'Mute'}
          >
            <Glyph d={muted ? MUTED : SOUND} />
          </Touchable>
          <Touchable
            onPress={() => {
              load();
              setFullscreen(true);
              setFsRequested(true);
            }}
            hitSlop={8}
            accessibilityLabel="Full screen"
          >
            <Glyph d={EXPAND} />
          </Touchable>
        </View>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  // Part tabs sit ABOVE the card, on the page background — the card itself is black and
  // corner-clipped, so tabs inside it would read as part of the video.
  partRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 8,
  },
  partTab: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  partTabOn: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  partTabPressed: { opacity: 1 },
  partTabText: { fontFamily: FONTS.sansMedium, fontSize: 13, color: T.ink2 },
  partTabTextOn: { fontFamily: FONTS.sansSemibold, color: '#FFFFFF' },
  card: {
    marginHorizontal: 18,
    marginTop: 4,
    marginBottom: 8,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  stage: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000000' },
  bigPlayHit: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  bigPlay: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(22,22,20,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
  },
  spinner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  errText: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: '#FFFFFF' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: T.ink,
  },
  time: { fontFamily: FONTS.mono, fontSize: 11, color: 'rgba(255,255,255,0.85)', minWidth: 74 },
  trackHit: { flex: 1, height: 24, justifyContent: 'center' },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  buffered: {
    ...StyleSheet.absoluteFillObject,
    right: undefined,
    backgroundColor: 'rgba(255,255,255,0.42)',
  },
  played: { ...StyleSheet.absoluteFillObject, right: undefined, backgroundColor: '#FFFFFF' },
  knob: {
    position: 'absolute',
    top: 6,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
  },
});
