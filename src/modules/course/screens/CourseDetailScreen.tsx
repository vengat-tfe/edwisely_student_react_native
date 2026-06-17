// Course detail — 1:1 with the prototype's CourseDetailPage. Hero + 5 tabs
// (Overview / Study / Tasks / Practice / Analytics) + material/deck/leaderboard/
// syllabus sheets. Transcribed from the prototype's inline styles.
import { useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, Loader, Touchable } from '@core/components';
import { showToast } from '@core/utils';

import {
  Avatar,
  Bar,
  CourseDetailSkeleton,
  DeckViewer,
  GradientBg,
  Icon,
  LeaderboardSheet,
  MaterialViewer,
  Ring,
  SolidButton,
  SubHead,
  SyllabusDrawer,
  DeadlineChooser,
} from '../components';
import type { IconProps } from '../Icons';
import {
  ATT_BY_COURSE,
  COURSES,
  COURSE_DETAIL,
  COURSE_DETAIL_DEFAULT,
  QUIZZES,
  REASON_KINDS,
  TASK_STATUS,
  TOPIC_RESOURCES,
  courseSwoc,
  typeMeta,
} from '../data/courses';
import {
  COURSE_TONES,
  FONTS,
  gradeColor,
  inkOn,
  ORANGE,
  serifBold,
  ST,
  T,
  TEAL,
  type Tone,
} from '../theme';
import { TEST_SUBJECT } from '../constants';
import { useCourseOverview, usePracticeTests, useStudyContent } from '../hooks/useCourseOverview';
import type {
  CoMaterial,
  CoPracticeTest,
  CourseOverview,
  CourseStackParamList,
  Material,
  PracticeTestsInfo,
  Quiz,
  TopicItem,
} from '../types';

type TabKey = 'overview' | 'study' | 'tasks' | 'practice' | 'grades';

const STUDENT_FIRST = 'Aarav';
const initialsOf = (name: string, strip = ''): string =>
  name
    .replace(strip, '')
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

// ── API → existing-UI adapters (keep the prototype components, feed them real data) ──
const practiceToQuizzes = (info: PracticeTestsInfo | undefined, code: string): Quiz[] => {
  if (!info) return [];
  const map = (t: CoPracticeTest, completed: boolean): Quiz => ({
    id: String(t.id),
    code,
    title: t.name,
    scope: t.description || t.topic_code || 'Practice',
    qCount: t.total_questions,
    status: completed ? 'completed' : 'active',
    score: completed && t.performance != null ? Math.round(t.performance) : undefined,
    correct: t.correct_questions ?? undefined,
    total: t.total_questions,
    when: (t.created_at || '').slice(0, 10),
  });
  return [
    ...info.in_progress.map((t) => map(t, false)),
    ...info.completed.map((t) => map(t, true)),
  ];
};

const apiMaterialsToMaterials = (mats: CoMaterial[] | undefined): Material[] => {
  if (!mats) return [];
  return mats.map((m) => {
    const ft = (m.file_type || '').toLowerCase();
    const isVideo = ft.includes('video');
    return {
      title: m.name,
      kind: isVideo ? 'Video' : 'Document',
      icon: isVideo ? Icon.video : Icon.docs,
      by: m.faculty_name ?? 'Faculty',
      mins: m.readtime,
    };
  });
};

export const CourseDetailScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<CourseStackParamList, 'CourseDetail'>>();
  const code = route.params.code;
  const c = COURSES.find((x) => x.code === code) ?? COURSES[0]!;
  const tone: Tone =
    COURSE_TONES[COURSES.findIndex((x) => x.code === c.code) % COURSE_TONES.length] ?? ORANGE;
  const detail = COURSE_DETAIL[c.code] ?? COURSE_DETAIL_DEFAULT;
  const status = TASK_STATUS(tone);
  const courseQuizzes = QUIZZES.filter((q) => q.code === c.code);

  // Real course-page data (Overview tab). Other tabs stay on fake data until their
  // APIs exist. Uses TEST_SUBJECT until a real subjects-list provides per-course IDs.
  // Errors surface via the global popup (no inline handling).
  const { data: overview, isLoading: ovLoading } = useCourseOverview(TEST_SUBJECT);
  const heroPct = overview?.stats?.avg_mastery ?? c.progress;
  const heroFaculty = overview?.faculty_details?.faculty_name ?? c.faculty;

  const { data: study, isLoading: studyLoading } = useStudyContent(TEST_SUBJECT);
  const { data: practice, isLoading: practiceLoading } = usePracticeTests(TEST_SUBJECT);
  const realQuizzes = practiceToQuizzes(practice, c.code);
  const realMaterials = apiMaterialsToMaterials(study?.materials);

  const [tab, setTab] = useState<TabKey>('overview');
  const [deck, setDeck] = useState<{ topics: TopicItem[]; index: number } | null>(null);
  const [material, setMaterial] = useState<Material | null>(null);
  const [lbOpen, setLbOpen] = useState(false);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  const [studySel, setStudySel] = useState<number | 'materials'>(() => {
    const i = detail.units.findIndex((u) => u.current);
    return i >= 0 ? i : 0;
  });
  const [planned, setPlanned] = useState<Record<string, string>>({});
  const [planPick, setPlanPick] = useState<string | null>(null);
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });
  const scrollRef = useRef<ScrollView>(null);

  const goTab = (k: TabKey): void => {
    setTab(k);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };
  const openResume = (): void => {
    const r = detail.resume;
    let ui = detail.units.findIndex((u) => u.name === r.unit);
    if (ui < 0) ui = detail.units.findIndex((u) => u.current);
    if (ui < 0) ui = 0;
    let ti = detail.units[ui]!.topics.findIndex((t) => t.name === r.topic);
    if (ti < 0)
      ti = Math.max(
        0,
        detail.units[ui]!.topics.findIndex((t) => t.current),
      );
    setStudySel(ui);
    setTab('study');
    setDeck({ topics: detail.units[ui]!.topics, index: ti < 0 ? 0 : ti });
  };

  const TABS: { k: TabKey; label: string; icon: ComponentType<IconProps>; badge?: number }[] = [
    { k: 'overview', label: 'Overview', icon: Icon.home },
    { k: 'study', label: 'Study', icon: Icon.book },
    {
      k: 'tasks',
      label: 'Tasks',
      icon: Icon.docs,
      badge: detail.tasks.filter((t) => t.status === 'todo').length,
    },
    { k: 'practice', label: 'Practice', icon: Icon.target },
    { k: 'grades', label: 'Analytics', icon: Icon.trend },
  ];

  return (
    <View style={styles.root}>
      {/* Hero */}
      <View
        style={[styles.hero, { paddingTop: insets.top + 12 }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setHeroSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
        }}
      >
        <GradientBg
          width={heroSize.w}
          height={heroSize.h}
          tone={tone}
          hexSize={130}
          hexTop={-34}
          hexRight={-18}
          id="cd-hero"
        />
        <View style={styles.heroRow}>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.heroBtn}
          >
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={styles.heroAvatar}>
            <Text style={styles.heroAvatarText}>{initialsOf(c.name)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroCode}>
              {c.code} · {heroFaculty}
            </Text>
            <Text style={styles.heroName} numberOfLines={1}>
              {c.name}
            </Text>
          </View>
          <Touchable
            accessibilityLabel="Syllabus"
            onPress={() => setSyllabusOpen(true)}
            style={styles.heroBtn}
          >
            <Icon.book size={16} color="#fff" />
          </Touchable>
          <Ring value={heroPct} size={48} stroke={5} color="#fff" track="rgba(255,255,255,0.3)">
            <Text style={styles.heroRing}>{heroPct}%</Text>
          </Ring>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBar}
        >
          {TABS.map((t) => {
            const on = tab === t.k;
            const TI = t.icon;
            return (
              <Touchable
                key={t.k}
                accessibilityLabel={t.label}
                onPress={() => goTab(t.k)}
                style={[styles.tab, on ? { borderBottomColor: tone.solid } : null]}
              >
                <TI size={15} color={on ? tone.solid : T.mutedSoft} />
                <Text
                  style={[
                    styles.tabText,
                    {
                      color: on ? tone.ink : T.muted,
                      fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                    },
                  ]}
                >
                  {t.label}
                </Text>
                {t.badge && t.badge > 0 ? (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{t.badge}</Text>
                  </View>
                ) : null}
              </Touchable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView ref={scrollRef} style={styles.flex1} showsVerticalScrollIndicator={false}>
        {tab === 'overview' ? (
          <OverviewTab
            c={c}
            detail={detail}
            tone={tone}
            overview={overview}
            ovLoading={ovLoading}
            goTab={goTab}
            openResume={openResume}
            openSyllabus={() => setSyllabusOpen(true)}
          />
        ) : null}
        {tab === 'study' ? (
          <StudyTab
            detail={detail}
            tone={tone}
            studySel={studySel}
            setStudySel={setStudySel}
            setMaterial={setMaterial}
            setDeck={setDeck}
            materials={study ? realMaterials : detail.materials}
            materialsLoading={studyLoading}
          />
        ) : null}
        {tab === 'tasks' ? (
          <TasksTab
            detail={detail}
            tone={tone}
            status={status}
            planned={planned}
            setPlanned={setPlanned}
            planPick={planPick}
            setPlanPick={setPlanPick}
          />
        ) : null}
        {tab === 'practice' ? (
          <PracticeTab
            c={c}
            detail={detail}
            tone={tone}
            quizzes={realQuizzes}
            loading={practiceLoading}
            openLb={() => setLbOpen(true)}
          />
        ) : null}
        {tab === 'grades' ? (
          <AnalyticsTab
            c={c}
            detail={detail}
            tone={tone}
            quizzes={courseQuizzes}
            goTab={goTab}
            openLb={() => setLbOpen(true)}
          />
        ) : null}
      </ScrollView>

      {/* Sheets */}
      {deck ? (
        <DeckViewer
          topics={deck.topics}
          deckIndex={deck.index}
          tone={tone}
          insets={insets}
          onClose={() => setDeck(null)}
        />
      ) : null}
      {material ? (
        <MaterialViewer
          material={material}
          tone={tone}
          insets={insets}
          onClose={() => setMaterial(null)}
        />
      ) : null}
      {lbOpen ? (
        <LeaderboardSheet course={c} tone={tone} insets={insets} onClose={() => setLbOpen(false)} />
      ) : null}
      {syllabusOpen ? (
        <SyllabusDrawer
          detail={detail}
          tone={tone}
          insets={insets}
          onClose={() => setSyllabusOpen(false)}
          onJump={(i) => {
            setStudySel(i);
            setTab('study');
            scrollRef.current?.scrollTo({ y: 0, animated: false });
            setSyllabusOpen(false);
          }}
        />
      ) : null}
    </View>
  );
};

// ─────────────────────────────── shared bits ───────────────────────────────
type Detail = typeof COURSE_DETAIL_DEFAULT;
const Eyebrow = ({ children }: { children: ReactNode }): JSX.Element => (
  <Text style={styles.eyebrow}>{children}</Text>
);

// ─────────────────────────────────── OVERVIEW ───────────────────────────────
const OverviewTab = ({
  c,
  detail,
  tone,
  overview,
  ovLoading,
  goTab,
  openResume,
  openSyllabus,
}: {
  c: (typeof COURSES)[number];
  detail: Detail;
  tone: Tone;
  overview?: CourseOverview;
  ovLoading?: boolean;
  goTab: (k: TabKey) => void;
  openResume: () => void;
  openSyllabus: () => void;
}): JSX.Element => {
  const allTopics = detail.units.flatMap((u) => u.topics);
  const fakeMastered = allTopics.filter((t) => t.mastery >= 80).length;
  const fakeAvg = Math.round(
    allTopics.reduce((s, t) => s + (t.mastery || 0), 0) / allTopics.length,
  );
  const nTopics = allTopics.length;
  const sylPct = Math.round(detail.units.reduce((a, u) => a + u.pct, 0) / detail.units.length);
  const unitsDone = detail.units.filter((u) => u.pct === 100).length;
  const sw = courseSwoc(c.code);
  const studied = allTopics.filter((t) => t.mastery > 0).sort((a, b) => b.mastery - a.mastery);
  const strong = studied.slice(0, 2);
  const weak = studied.slice(-2).reverse();
  const pending = detail.tasks.filter((t) => t.kind === 'pending');

  // Real stats from the API when available, else the fake-derived values.
  const st = overview?.stats;
  const avg = st?.avg_mastery ?? fakeAvg;
  const stats = [
    { v: `${avg}%`, l: 'avg mastery', icon: Icon.target, col: gradeColor(avg) },
    {
      v: st ? `${st.topics_mastered}/${st.total_topics}` : `${fakeMastered}/${nTopics}`,
      l: 'topics mastered',
      icon: Icon.check,
      col: ST.success,
    },
    { v: `#${st?.rank ?? c.rank}`, l: 'rank in class', icon: Icon.trophy, col: ORANGE.solid },
    { v: st?.time_spent ?? c.hours, l: 'time on course', icon: Icon.clock, col: tone.solid },
  ];

  // "Continue where you left off" from the API when the student has opened a card.
  const wl = overview?.where_u_left;
  const resume =
    wl && wl.deck_id != null
      ? {
          topic: wl.unit_name ?? detail.resume.topic,
          unit: wl.syllabus_name ?? detail.resume.unit,
          card: wl.card_number ?? detail.resume.card,
          cards: wl.total_cards ?? detail.resume.cards,
        }
      : detail.resume;

  // INITIAL landing fetch → screen-shaped skeleton that mirrors this Overview
  // layout (no centered spinner, no layout jump). Hero + tab bar stay visible
  // above the ScrollView. Refetches keep the rest of the UI; the error/retry path
  // surfaces via the global popup as before.
  if (ovLoading) {
    return <CourseDetailSkeleton />;
  }

  const masteryRow = (t: TopicItem): JSX.Element => (
    <View key={t.name} style={styles.mRow}>
      <Text style={styles.mName} numberOfLines={1}>
        {t.name}
      </Text>
      <View style={{ width: 56 }}>
        <Bar value={t.mastery} color={gradeColor(t.mastery)} height={6} track={T.surfaceAlt} />
      </View>
      <Text style={[styles.mPct, { color: gradeColor(t.mastery) }]}>{t.mastery}%</Text>
    </View>
  );

  return (
    <View style={styles.tabPad}>
      {/* Announcement */}
      <View style={[styles.announce, { borderColor: `${ORANGE.solid}33` }]}>
        <View style={styles.announceIcon}>
          <Icon.bell size={14} color={ORANGE.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.rowWrap}>
            <Text style={styles.announceTitle}>{detail.announcement.title}</Text>
            <Text style={[styles.announceWhen, { color: ORANGE.ink }]}>
              {detail.announcement.when}
            </Text>
          </View>
          <Text style={styles.announceBody}>{detail.announcement.body}</Text>
        </View>
      </View>

      {/* Resume */}
      <Touchable
        accessibilityLabel="Continue"
        onPress={openResume}
        style={[styles.resume, { borderColor: `${tone.solid}33`, backgroundColor: tone.soft }]}
      >
        <View style={[styles.resumeIcon, { backgroundColor: tone.solid }]}>
          <Icon.play size={19} color={inkOn(tone.solid)} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.resumeKicker, { color: tone.ink }]}>
            Continue where you left off
          </Text>
          <Text style={styles.resumeTopic}>{resume.topic}</Text>
          <Text style={[styles.resumeUnit, { color: tone.ink }]}>
            {resume.unit} · card {resume.card} of {resume.cards}
          </Text>
        </View>
        <Icon.arrowRight size={18} color={tone.solid} />
      </Touchable>

      {/* Next class */}
      <View style={styles.card}>
        <Eyebrow>Next class · {detail.nextClass.when}</Eyebrow>
        <Text style={styles.nextTopic}>{detail.nextClass.topic}</Text>
        <View style={styles.spread}>
          <Text style={styles.smallMuted}>Your readiness</Text>
          <Text style={[styles.smallMono, { color: gradeColor(detail.nextClass.ready) }]}>
            {detail.nextClass.ready}%
          </Text>
        </View>
        <Bar
          value={detail.nextClass.ready}
          color={gradeColor(detail.nextClass.ready)}
          height={7}
          track={T.surfaceAlt}
        />
        <SolidButton
          label="Prep with practice"
          tone={tone.solid}
          onPress={() => goTab('practice')}
          height={36}
          fontSize={12.5}
          style={{ marginTop: 12 }}
        />
      </View>

      {/* Due soon */}
      <View style={styles.card}>
        <View style={[styles.spread, { marginBottom: 11 }]}>
          <Eyebrow>Due soon</Eyebrow>
          <Touchable accessibilityLabel="All tasks" onPress={() => goTab('tasks')}>
            <Text style={[styles.link, { color: tone.ink }]}>All tasks →</Text>
          </Touchable>
        </View>
        {pending.length === 0 ? (
          <Text style={styles.smallMutedSoft}>Nothing due — you&apos;re clear.</Text>
        ) : (
          pending.slice(0, 3).map((t, i) => (
            <View key={i} style={styles.dueRow}>
              <View style={[styles.dueDot, { backgroundColor: ORANGE.solid }]} />
              <Text style={styles.dueTitle} numberOfLines={1}>
                {t.title}
              </Text>
              <Text style={styles.dueEnd}>{t.end}</Text>
            </View>
          ))
        )}
      </View>

      {/* At a glance */}
      <View style={styles.grid2}>
        {stats.map((s, i) => {
          const SI = s.icon;
          return (
            <View key={i} style={[styles.card, styles.statCard]}>
              <SI size={15} color={s.col} />
              <Text style={styles.statV}>{s.v}</Text>
              <Text style={styles.statL}>{s.l}</Text>
            </View>
          );
        })}
      </View>

      {/* Syllabus card */}
      <Touchable accessibilityLabel="Syllabus" onPress={openSyllabus} style={styles.card}>
        <View style={[styles.row, { marginBottom: 10 }]}>
          <View style={[styles.miniIcon, { backgroundColor: tone.soft }]}>
            <Icon.book size={14} color={tone.solid} />
          </View>
          <Text style={styles.cardHeadText}>Syllabus</Text>
          <Text style={styles.smallMutedSoft}>
            · {detail.units.length} units · {nTopics} topics
          </Text>
          <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Text style={[styles.viewLink, { color: tone.ink }]}>View</Text>
            <Icon.arrowRight size={12} color={tone.solid} />
          </View>
        </View>
        <View style={[styles.spread, { marginBottom: 4 }]}>
          <Text style={styles.smallMuted}>Syllabus completed</Text>
          <Text style={[styles.smallMono, { color: tone.ink }]}>{sylPct}%</Text>
        </View>
        <Bar value={sylPct} color={tone.solid} height={7} track={T.surfaceAlt} />
        <Text style={[styles.smallMutedSoft, { marginTop: 5 }]}>
          {unitsDone} of {detail.units.length} units complete
        </Text>
      </Touchable>

      {/* Where you're slipping */}
      {sw.focus.length > 0 ? (
        <View style={[styles.card, { borderColor: `${ST.warning}55` }]}>
          <View style={[styles.row, { marginBottom: 11 }]}>
            <View style={[styles.miniIcon, { backgroundColor: `${ST.warning}1f` }]}>
              <Icon.target size={14} color={ST.warning} />
            </View>
            <Text style={styles.cardHeadText}>Where you&apos;re slipping</Text>
          </View>
          <View style={{ gap: 10 }}>
            {sw.focus.slice(0, 3).map((f, i) => {
              const rk = REASON_KINDS[f.reason];
              const RI = rk.icon;
              return (
                <View key={i} style={styles.slipRow}>
                  <RI size={14} color={rk.color} style={{ marginTop: 1 }} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.slipTopic}>{f.topic}</Text>
                    <Text style={styles.smallMutedSoft}>{f.signal}</Text>
                  </View>
                </View>
              );
            })}
          </View>
          <SolidButton
            label="Start a catch-up"
            tone={tone.solid}
            leadingIcon={Icon.zap}
            onPress={() => {
              showToast('Opening catch-up track');
              goTab('practice');
            }}
            height={36}
            fontSize={12.5}
            style={{ marginTop: 12 }}
          />
        </View>
      ) : null}

      {/* Strongest / Needs work */}
      {studied.length > 0 ? (
        <>
          <View style={styles.card}>
            <View style={[styles.row, { marginBottom: 11 }]}>
              <Icon.trend size={12} color={ST.success} />
              <Text style={[styles.miniHead, { color: ST.success }]}>STRONGEST TOPICS</Text>
            </View>
            <View style={{ gap: 10 }}>{strong.map(masteryRow)}</View>
          </View>
          <View style={styles.card}>
            <View style={[styles.spread, { marginBottom: 11 }]}>
              <View style={styles.row}>
                <Icon.flag size={12} color={ORANGE.solid} />
                <Text style={[styles.miniHead, { color: ORANGE.ink }]}>NEEDS WORK</Text>
              </View>
              <Touchable accessibilityLabel="Practice" onPress={() => goTab('practice')}>
                <Text style={[styles.link, { color: tone.ink }]}>Practice →</Text>
              </Touchable>
            </View>
            <View style={{ gap: 10 }}>{weak.map(masteryRow)}</View>
          </View>
        </>
      ) : null}

      {/* Spotlight */}
      {detail.spotlight.length > 0 ? (
        <View>
          <SubHead icon={Icon.sparkles} label="Spotlight" color={tone.solid} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {detail.spotlight.map((s, i) => {
              const SI = s.icon;
              return (
                <View key={i} style={[styles.card, styles.spotCard]}>
                  <View style={styles.row}>
                    <View style={[styles.miniIcon, { backgroundColor: tone.soft }]}>
                      <SI size={15} color={tone.solid} />
                    </View>
                    <Text
                      style={[styles.spotKind, { color: tone.ink, backgroundColor: tone.soft }]}
                    >
                      {s.kind}
                    </Text>
                  </View>
                  <Text style={styles.spotTitle}>{s.title}</Text>
                  <Text style={styles.spotDesc}>{s.desc}</Text>
                  <Text style={styles.smallMutedSoft}>From {s.by}</Text>
                </View>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Instructor & schedule */}
      <View style={styles.card}>
        <SubHead icon={Icon.user} label="Instructor & schedule" color={tone.solid} />
        <View style={[styles.row, { marginBottom: 12 }]}>
          <Avatar initials={initialsOf(detail.instructor.name, 'Dr. ')} size={40} />
          <View style={{ minWidth: 0, flex: 1 }}>
            <Text style={styles.instrName}>{detail.instructor.name}</Text>
            <Text style={styles.smallMuted}>{detail.instructor.role}</Text>
            <Text style={[styles.smallMonoSoft, { marginTop: 2 }]}>
              Office hours · {detail.instructor.office}
            </Text>
          </View>
        </View>
        <View style={{ gap: 7 }}>
          {detail.scheduleDays.map((d, i) => (
            <View key={i} style={styles.schedRow}>
              <Text style={[styles.schedDay, { color: tone.ink }]}>{d.day}</Text>
              <Text style={styles.schedTime} numberOfLines={1}>
                {d.time} · {d.room}
              </Text>
              <Text
                style={[
                  styles.schedMode,
                  d.mode === 'Lab'
                    ? { color: TEAL.ink, backgroundColor: TEAL.soft }
                    : { color: tone.ink, backgroundColor: tone.soft },
                ]}
              >
                {d.mode}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

// ─────────────────────────────────── STUDY ───────────────────────────────────
const StudyTab = ({
  detail,
  tone,
  studySel,
  setStudySel,
  setMaterial,
  setDeck,
  materials,
  materialsLoading,
}: {
  detail: Detail;
  tone: Tone;
  studySel: number | 'materials';
  setStudySel: (s: number | 'materials') => void;
  setMaterial: (m: Material) => void;
  setDeck: (d: { topics: TopicItem[]; index: number }) => void;
  materials: Material[]; // real (getStudyContent) when available, else fake
  materialsLoading?: boolean;
}): JSX.Element => {
  const isMat = studySel === 'materials';
  const u = !isMat ? detail.units[studySel] : undefined;

  const materialRow = (m: Material, i: number, compact = false): JSX.Element => {
    const MIc = m.icon;
    return (
      <Touchable
        key={i}
        accessibilityLabel={m.title}
        onPress={() => setMaterial(m)}
        style={[styles.matRow, { borderColor: m.new ? `${tone.solid}55` : T.line }]}
      >
        <View
          style={[
            styles.matIcon,
            { backgroundColor: tone.soft, width: compact ? 32 : 34, height: compact ? 32 : 34 },
          ]}
        >
          <MIc size={compact ? 15 : 16} color={tone.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.row}>
            <Text style={styles.matTitle} numberOfLines={1}>
              {m.title}
            </Text>
            {m.new ? <Text style={styles.newPill}>New</Text> : null}
          </View>
          <Text style={styles.smallMonoSoft}>
            {m.kind}
            {m.mins ? ` · ${m.mins} min` : ''}
            {m.by ? ` · ${m.by}` : ''}
            {m.when ? ` · ${m.when}` : ''}
          </Text>
        </View>
        {m.done ? <Icon.check size={14} color={ST.success} /> : null}
      </Touchable>
    );
  };

  return (
    <View>
      {/* Unit selector */}
      <View style={styles.unitBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.unitBar}
        >
          {detail.units.map((un, i) => {
            const on = studySel === i;
            return (
              <Touchable
                key={i}
                accessibilityLabel={un.name}
                onPress={() => setStudySel(i)}
                style={[
                  styles.unitChip,
                  on ? { backgroundColor: tone.solid, borderColor: tone.solid } : null,
                ]}
              >
                <View
                  style={[
                    styles.unitChipNum,
                    {
                      backgroundColor:
                        un.pct === 100
                          ? on
                            ? 'rgba(255,255,255,0.25)'
                            : ST.successSoft
                          : on
                            ? 'rgba(255,255,255,0.22)'
                            : T.surfaceAlt,
                    },
                  ]}
                >
                  {un.pct === 100 ? (
                    <Icon.check size={10} color={on ? '#fff' : ST.success} />
                  ) : (
                    <Text style={[styles.unitChipNumText, { color: on ? '#fff' : T.mutedSoft }]}>
                      {i + 1}
                    </Text>
                  )}
                </View>
                <Text style={[styles.unitChipText, { color: on ? inkOn(tone.solid) : T.ink }]}>
                  {un.name}
                </Text>
              </Touchable>
            );
          })}
          <Touchable
            accessibilityLabel="Materials"
            onPress={() => setStudySel('materials')}
            style={[
              styles.unitChip,
              isMat ? { backgroundColor: tone.solid, borderColor: tone.solid } : null,
            ]}
          >
            <Icon.docs size={13} color={isMat ? '#fff' : T.mutedSoft} />
            <Text style={[styles.unitChipText, { color: isMat ? inkOn(tone.solid) : T.ink }]}>
              Materials {materials.length}
            </Text>
          </Touchable>
        </ScrollView>
      </View>

      <View style={styles.studyBody}>
        {isMat ? (
          <>
            <Text style={styles.studyH2}>Materials</Text>
            <Text style={[styles.smallMuted, { marginBottom: 14 }]}>
              Slides, readings, videos and links shared for this course.
            </Text>
            {materialsLoading ? (
              <View style={styles.tabLoading}>
                <Loader label="Loading materials…" color={tone.solid} />
              </View>
            ) : materials.length === 0 ? (
              <EmptyState title="No materials yet" body="Course materials will appear here." />
            ) : (
              <View style={{ gap: 8 }}>{materials.map((m, i) => materialRow(m, i))}</View>
            )}
          </>
        ) : u ? (
          <>
            <View style={[styles.row, { marginBottom: 4 }]}>
              <Text style={styles.studyH2}>{u.name}</Text>
              {u.current ? (
                <Text style={[styles.currentPill, { color: tone.ink, backgroundColor: tone.soft }]}>
                  Current
                </Text>
              ) : null}
            </View>
            <View style={[styles.row, { marginBottom: 16 }]}>
              <View style={{ flex: 1 }}>
                <Bar
                  value={u.pct}
                  color={u.pct === 100 ? ST.success : tone.solid}
                  height={7}
                  track={T.surfaceAlt}
                />
              </View>
              <Text style={styles.smallMono}>
                {u.pct}% · {u.topics.length} decks
              </Text>
            </View>

            {/* Faculty materials */}
            {(() => {
              const facMats: Material[] = [
                ...(u.materials ?? []),
                ...u.topics.flatMap((t) => TOPIC_RESOURCES[t.name] ?? []),
              ];
              if (!facMats.length) return null;
              return (
                <View
                  style={[
                    styles.facMats,
                    { backgroundColor: tone.soft, borderColor: `${tone.solid}33` },
                  ]}
                >
                  <View style={[styles.row, { marginBottom: 11 }]}>
                    <View style={[styles.miniIcon, { backgroundColor: '#fff' }]}>
                      <Icon.docs size={14} color={tone.solid} />
                    </View>
                    <Text style={styles.cardHeadText}>Materials & resources</Text>
                    <Text style={[styles.fromFaculty, { color: tone.ink }]}>From faculty</Text>
                  </View>
                  <View style={{ gap: 8 }}>{facMats.map((m, mi) => materialRow(m, mi, true))}</View>
                </View>
              );
            })()}

            {/* Study decks */}
            <SubHead
              icon={Icon.layers}
              label="Study decks"
              eyebrow={`${u.topics.length} decks`}
              color={tone.solid}
            />
            <View style={styles.grid2}>
              {u.topics.map((t, ti) => (
                <Touchable
                  key={ti}
                  accessibilityLabel={t.name}
                  onPress={() => setDeck({ topics: u.topics, index: ti })}
                  style={[styles.deckCard, { borderColor: t.current ? `${tone.solid}55` : T.line }]}
                >
                  <View
                    style={[
                      styles.deckStripe,
                      {
                        backgroundColor: t.current
                          ? tone.solid
                          : t.mastery > 0
                            ? tone.solid
                            : T.lineSoft,
                      },
                    ]}
                  />
                  <View style={styles.deckInner}>
                    <View style={styles.spread}>
                      <View style={[styles.deckIcon, { backgroundColor: tone.soft }]}>
                        <Icon.layers size={17} color={tone.solid} />
                      </View>
                      {t.done ? (
                        <Text
                          style={[
                            styles.deckTag,
                            { color: ST.success, backgroundColor: ST.successSoft },
                          ]}
                        >
                          DONE
                        </Text>
                      ) : t.current ? (
                        <Text
                          style={[styles.deckTag, { color: tone.ink, backgroundColor: tone.soft }]}
                        >
                          CURRENT
                        </Text>
                      ) : (
                        <Text style={styles.deckTagPlain}>Deck {ti + 1}</Text>
                      )}
                    </View>
                    <Text style={styles.deckName}>{t.name}</Text>
                    <View style={{ marginTop: 'auto' }}>
                      <View style={[styles.spread, { marginBottom: t.mastery > 0 ? 5 : 0 }]}>
                        <Text style={styles.smallMonoSoft}>{t.cards} cards</Text>
                        {t.mastery > 0 ? (
                          <Text style={[styles.smallMono, { color: gradeColor(t.mastery) }]}>
                            {t.mastery}%
                          </Text>
                        ) : null}
                      </View>
                      {t.mastery > 0 ? (
                        <Bar
                          value={t.mastery}
                          color={gradeColor(t.mastery)}
                          height={5}
                          track={T.surfaceAlt}
                        />
                      ) : null}
                    </View>
                    <View style={[styles.row, { gap: 5 }]}>
                      <Icon.play size={11} color={t.done ? T.muted : tone.solid} />
                      <Text style={[styles.deckCta, { color: t.done ? T.muted : tone.ink }]}>
                        {t.done ? 'Review' : t.current ? 'Resume' : 'Study'}
                      </Text>
                    </View>
                  </View>
                </Touchable>
              ))}
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
};

// ─────────────────────────────────── TASKS ───────────────────────────────────
const TasksTab = ({
  detail,
  tone,
  status,
  planned,
  setPlanned,
  planPick,
  setPlanPick,
}: {
  detail: Detail;
  tone: Tone;
  status: ReturnType<typeof TASK_STATUS>;
  planned: Record<string, string>;
  setPlanned: (fn: (p: Record<string, string>) => Record<string, string>) => void;
  planPick: string | null;
  setPlanPick: (k: string | null) => void;
}): JSX.Element => {
  const groups = [
    { key: 'pending' as const, label: 'Due now', hint: 'open & ticking', col: ORANGE },
    { key: 'upcoming' as const, label: 'Coming up', hint: 'not open yet', col: tone },
    {
      key: 'completed' as const,
      label: 'Done',
      hint: 'submitted or graded',
      col: { ink: ST.success, soft: ST.successSoft },
    },
  ];
  return (
    <View style={[styles.tabPad, { gap: 18 }]}>
      {groups.map((g) => {
        const items = detail.tasks.filter((t) => t.kind === g.key);
        if (!items.length) return null;
        return (
          <View key={g.key}>
            <View style={[styles.row, { marginBottom: 11 }]}>
              <Text style={styles.groupLabel}>{g.label}</Text>
              <Text style={[styles.groupCount, { color: g.col.ink, backgroundColor: g.col.soft }]}>
                {items.length}
              </Text>
              <Text style={[styles.smallMutedSoft, { marginLeft: 'auto' }]}>{g.hint}</Text>
            </View>
            <View style={{ gap: 9 }}>
              {items.map((t, i) => {
                const tm = typeMeta(t.type);
                const TI = tm.icon;
                const st = status[t.status];
                const key = `${g.key}-${i}`;
                const isAdded = !!planned[key];
                const canPlan = g.key !== 'completed';
                const isPending = g.key === 'pending';
                const isUpcoming = g.key === 'upcoming';
                return (
                  <View
                    key={i}
                    style={[
                      styles.taskCard,
                      { borderColor: isPending ? `${ORANGE.solid}44` : T.line },
                    ]}
                  >
                    <View style={styles.taskTop}>
                      <View style={[styles.taskIcon, { backgroundColor: tm.tone.soft }]}>
                        <TI size={16} color={tm.tone.solid} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.rowWrap}>
                          <Text style={styles.taskTitle}>{t.title}</Text>
                          <Text
                            style={[styles.taskStatus, { color: st.fg, backgroundColor: st.bg }]}
                          >
                            {st.label}
                          </Text>
                        </View>
                        <View style={[styles.rowWrap, { marginTop: 7 }]}>
                          <Text style={styles.smallMonoSoft}>{t.type}</Text>
                          {isUpcoming && t.start !== '—' ? (
                            <View style={styles.row}>
                              <Icon.play size={10} color={tone.solid} />
                              <Text style={[styles.opensText, { color: tone.ink }]}>
                                Opens {t.start}
                              </Text>
                            </View>
                          ) : null}
                          {t.end !== '—' && g.key !== 'completed' ? (
                            <View
                              style={[
                                styles.dueChip,
                                isPending
                                  ? { backgroundColor: `${ST.danger}12` }
                                  : { backgroundColor: ORANGE.soft },
                              ]}
                            >
                              <Icon.clock size={11} color={isPending ? ST.danger : ORANGE.solid} />
                              <Text
                                style={[
                                  styles.dueChipText,
                                  { color: isPending ? ST.danger : ORANGE.ink },
                                ]}
                              >
                                Due {t.end}
                              </Text>
                            </View>
                          ) : null}
                          {g.key === 'completed' ? (
                            <Text style={styles.smallMonoSoft}>
                              {t.end}
                              {t.score ? ` · ${t.score}` : ''}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      {g.key === 'completed' && t.status === 'graded' ? (
                        <Text style={styles.gradedScore}>{t.score}</Text>
                      ) : null}
                    </View>
                    {canPlan ? (
                      <View style={[styles.row, { marginTop: 11 }]}>
                        {isAdded ? (
                          <View style={styles.inPlanner}>
                            <Icon.check size={12} color={ST.success} />
                            <Text style={styles.inPlannerText}>In planner</Text>
                          </View>
                        ) : (
                          <Touchable
                            accessibilityLabel="Plan it"
                            onPress={() => setPlanPick(planPick === key ? null : key)}
                            style={[
                              styles.planBtn,
                              planPick === key
                                ? { borderColor: tone.solid, backgroundColor: tone.soft }
                                : null,
                            ]}
                          >
                            <Icon.plus size={13} color={planPick === key ? tone.solid : T.muted} />
                            <Text
                              style={[
                                styles.planBtnText,
                                { color: planPick === key ? tone.ink : T.muted },
                              ]}
                            >
                              Plan it
                            </Text>
                          </Touchable>
                        )}
                        {isPending ? (
                          <View style={{ marginLeft: 'auto' }}>
                            <SolidButton
                              label={t.type === 'Lab' ? 'Open' : 'Start'}
                              tone={tone.solid}
                              leadingIcon={t.type === 'Lab' ? Icon.code : undefined}
                              height={34}
                              onPress={() =>
                                showToast(
                                  `${t.type === 'Lab' ? 'Opening' : 'Starting'}: ${t.title}`,
                                )
                              }
                            />
                          </View>
                        ) : (
                          <Text style={[styles.smallMonoSoft, { marginLeft: 'auto' }]}>
                            Not open yet
                          </Text>
                        )}
                      </View>
                    ) : null}
                    {planPick === key && !isAdded ? (
                      <DeadlineChooser
                        onPick={(d) => {
                          setPlanned((p) => ({ ...p, [key]: d }));
                          setPlanPick(null);
                          showToast('Added to your plan');
                        }}
                        onCancel={() => setPlanPick(null)}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
};

// ─────────────────────────────────── PRACTICE ───────────────────────────────
const PracticeTab = ({
  c,
  detail,
  tone,
  quizzes,
  loading,
  openLb,
}: {
  c: (typeof COURSES)[number];
  detail: Detail;
  tone: Tone;
  quizzes: Quiz[];
  loading?: boolean;
  openLb: () => void;
}): JSX.Element => (
  <View style={[styles.tabPad, { gap: 16 }]}>
    <View
      style={[styles.practiceHint, { backgroundColor: tone.soft, borderColor: `${tone.solid}33` }]}
    >
      <Icon.target size={17} color={tone.solid} />
      <Text style={styles.practiceHintText}>
        Self-paced practice — targets your weaker topics first. Scores build readiness, never your
        grade.
      </Text>
    </View>
    <SolidButton
      label="New practice test"
      tone={tone.solid}
      leadingIcon={Icon.plus}
      height={42}
      fontSize={13.5}
      onPress={() => showToast('Starting a new practice test')}
    />

    <View>
      <SubHead
        icon={Icon.layers}
        label="Your practice tests"
        eyebrow={loading ? 'loading…' : `${quizzes.length} taken`}
        color={tone.solid}
      />
      {loading ? (
        <View style={styles.tabLoading}>
          <Loader label="Loading practice tests…" color={tone.solid} />
        </View>
      ) : quizzes.length === 0 ? (
        <EmptyState title="No practice tests yet" body="New tests will appear here." />
      ) : (
        <View style={{ gap: 10 }}>
          {quizzes.map((qz) => {
            const done = qz.status === 'completed';
            const sc = done
              ? (qz.score ?? 0) >= 80
                ? ST.success
                : (qz.score ?? 0) >= 60
                  ? ST.warning
                  : ST.danger
              : tone.solid;
            return (
              <View key={qz.id} style={[styles.card, { gap: 10 }]}>
                <View style={styles.row}>
                  <Text style={styles.smallMonoSoft}>
                    {qz.scope} · {qz.qCount} Qs
                  </Text>
                  <Text
                    style={[
                      styles.qzStatus,
                      {
                        marginLeft: 'auto',
                        color: done ? ST.success : tone.ink,
                        backgroundColor: done ? ST.successSoft : tone.soft,
                      },
                    ]}
                  >
                    {done ? 'Completed' : 'Active'}
                  </Text>
                </View>
                <Text style={styles.qzTitle}>{qz.title}</Text>
                <Text style={styles.smallMonoSoft}>{qz.when}</Text>
                {done ? (
                  <>
                    <View style={[styles.row, { gap: 12 }]}>
                      <Ring
                        value={qz.score ?? 0}
                        size={44}
                        stroke={5}
                        color={sc}
                        track={T.surfaceAlt}
                      >
                        <Text style={[styles.smallMonoBold, { color: sc }]}>{qz.score}%</Text>
                      </Ring>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.qzCorrect}>
                          {qz.correct}/{qz.total} correct
                        </Text>
                        <Text style={styles.smallMuted}>
                          {(qz.score ?? 0) >= 80
                            ? 'Strong'
                            : (qz.score ?? 0) >= 60
                              ? 'Keep going'
                              : 'Revisit'}
                        </Text>
                      </View>
                    </View>
                    <SolidButton
                      label="Practice again"
                      tone={tone.solid}
                      leadingIcon={Icon.refresh}
                      height={36}
                      fontSize={12.5}
                      onPress={() => showToast('Practising again')}
                    />
                  </>
                ) : (
                  <SolidButton
                    label="Start"
                    tone={tone.solid}
                    leadingIcon={Icon.play}
                    height={36}
                    fontSize={12.5}
                    onPress={() => showToast('Starting practice test')}
                  />
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>

    <View>
      <SubHead
        icon={Icon.sparkles}
        label="Recommended for you"
        eyebrow="targets weak topics"
        color={tone.solid}
      />
      <View style={{ gap: 10 }}>
        {detail.practice.map((p, i) => {
          const PI = p.kind === 'Code' ? Icon.code : p.kind === 'Cards' ? Icon.layers : Icon.target;
          return (
            <Touchable
              key={i}
              accessibilityLabel={p.title}
              onPress={() => showToast(`Practising: ${p.title}`)}
              style={[styles.card, { gap: 10, borderColor: p.weak ? `${ORANGE.solid}55` : T.line }]}
            >
              <View style={styles.row}>
                <View style={[styles.deckIcon, { backgroundColor: tone.soft }]}>
                  <PI size={16} color={tone.solid} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.recTitle}>{p.title}</Text>
                  <Text style={[styles.smallMonoSoft, { textTransform: 'uppercase' }]}>
                    {p.kind} · {p.items} items
                  </Text>
                </View>
                {p.weak ? (
                  <Text
                    style={[styles.focusPill, { color: ORANGE.ink, backgroundColor: ORANGE.soft }]}
                  >
                    Focus
                  </Text>
                ) : null}
              </View>
              {p.accuracy != null ? (
                <View>
                  <View style={[styles.spread, { marginBottom: 4 }]}>
                    <Text style={styles.smallMuted}>Best accuracy</Text>
                    <Text style={[styles.smallMono, { color: gradeColor(p.accuracy) }]}>
                      {p.accuracy}%
                    </Text>
                  </View>
                  <Bar
                    value={p.accuracy}
                    color={gradeColor(p.accuracy)}
                    height={6}
                    track={T.surfaceAlt}
                  />
                </View>
              ) : (
                <Text style={styles.smallMutedSoft}>Not attempted yet</Text>
              )}
              <View style={[styles.row, { gap: 5 }]}>
                <Icon.play size={11} color={tone.solid} />
                <Text style={[styles.deckCta, { color: tone.ink }]}>
                  {p.accuracy != null ? 'Practice again' : 'Start practice'}
                </Text>
              </View>
            </Touchable>
          );
        })}
      </View>
    </View>

    {/* Leaderboard entry */}
    <LbEntry c={c} tone={tone} onPress={openLb} />
  </View>
);

const LbEntry = ({
  c,
  tone,
  onPress,
}: {
  c: (typeof COURSES)[number];
  tone: Tone;
  onPress: () => void;
}): JSX.Element => {
  const [w, setW] = useState(0);
  return (
    <Touchable accessibilityLabel="Subject leaderboard" onPress={onPress} style={styles.lbEntry}>
      <View style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <GradientBg width={w} height={66} tone={tone} hexSize={0} id="lb-entry" />
      </View>
      <View style={styles.lbEntryIcon}>
        <Icon.trophy size={18} color="#fff" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.lbEntryTitle}>Subject leaderboard</Text>
        <Text style={styles.lbEntrySub}>You&apos;re ranked #{c.rank} in your section</Text>
      </View>
      <Icon.arrowRight size={18} color="#fff" />
    </Touchable>
  );
};

// ─────────────────────────────────── ANALYTICS ──────────────────────────────
const accColor = (a: number): string => (a >= 75 ? ST.success : a >= 50 ? ST.warning : ST.danger);

const AnalyticsTab = ({
  c,
  detail,
  tone,
  quizzes,
  goTab,
  openLb,
}: {
  c: (typeof COURSES)[number];
  detail: Detail;
  tone: Tone;
  quizzes: typeof QUIZZES;
  goTab: (k: TabKey) => void;
  openLb: () => void;
}): JSX.Element => {
  const data = useMemo(() => {
    const totPct = Math.round(
      (detail.grades.reduce((s, g) => s + g.score / g.max, 0) / detail.grades.length) * 100,
    );
    const att = ATT_BY_COURSE[c.code] ?? { pct: 85, present: 20, total: 24 };
    const attTrend = [82, 88, 79, 90, 84, att.pct];
    const allTopics = detail.units.flatMap((u) => u.topics);
    const studied = allTopics.filter((t) => t.mastery > 0);
    const avgMastery = studied.length
      ? Math.round(studied.reduce((s, t) => s + t.mastery, 0) / studied.length)
      : 0;
    const topicsDone = allTopics.filter((t) => t.done).length;
    const ranked = [...allTopics]
      .filter((t) => t.mastery > 0)
      .sort((a, b) => b.mastery - a.mastery);
    const weak = [...allTopics]
      .filter((t) => t.mastery > 0 && t.mastery < 50)
      .sort((a, b) => a.mastery - b.mastery);
    const strong = ranked.filter((t) => t.mastery >= 75);
    const notStarted = allTopics.filter((t) => t.mastery === 0);
    const cq = quizzes.filter((q) => q.status === 'completed');
    const practiceAvg = cq.length
      ? Math.round(cq.reduce((s, q) => s + (q.score ?? 0), 0) / cq.length)
      : null;
    const h = c.code.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const participation = {
      posts: 3 + (h % 6),
      doubts: 2 + (h % 4),
      answers: 1 + (h % 3),
      pollRate: 62 + (h % 33),
    };
    const timeWk = [2 + (h % 3), 3 + (h % 4), 2 + (h % 3), 4 + (h % 3), 2 + (h % 4), 3 + (h % 3)];
    const timeTotal = timeWk.reduce((a, b) => a + b, 0);
    const timeSplit = [
      { l: 'Lectures', v: 38 + (h % 12), col: tone.solid },
      { l: 'Practice', v: 24 + (h % 10), col: TEAL.solid },
      { l: 'Reading', v: 20 + (h % 8), col: ORANGE.solid },
      { l: 'Assignments', v: 14, col: T.mutedSoft },
    ];
    const kpis = [
      {
        v: `${totPct}%`,
        l: 'Performance',
        s: c.grade ? `proj. ${c.grade}` : 'running avg',
        col: gradeColor(totPct),
        ic: Icon.trend,
      },
      {
        v: `${att.pct}%`,
        l: 'Attendance',
        s: `${att.present}/${att.total} classes`,
        col: att.pct >= 75 ? ST.success : ST.danger,
        ic: Icon.users,
      },
      {
        v: practiceAvg != null ? `${practiceAvg}%` : '—',
        l: 'Practice',
        s: `${cq.length} tests`,
        col: practiceAvg != null ? accColor(practiceAvg) : T.mutedSoft,
        ic: Icon.target,
      },
      {
        v: `${topicsDone}/${allTopics.length}`,
        l: 'Reading',
        s: `${avgMastery}% mastery`,
        col: tone.solid,
        ic: Icon.book,
      },
      {
        v: `${participation.posts + participation.answers}`,
        l: 'Participation',
        s: `${participation.doubts} doubts`,
        col: TEAL.solid,
        ic: Icon.bell,
      },
    ];
    const swoc: Record<string, string[]> = {
      S: [
        strong[0] && `Strong grasp of ${strong[0].name}`,
        att.pct >= 85 && `High attendance — ${att.pct}%`,
        practiceAvg != null && practiceAvg >= 80 && `Practice averaging ${practiceAvg}%`,
        totPct >= 75 && `Solid exam scores (${totPct}%)`,
      ].filter(Boolean) as string[],
      W: [
        weak[0] && `${weak[0].name} is shaky (${weak[0].mastery}%)`,
        practiceAvg != null && practiceAvg < 60 && `Practice accuracy low (${practiceAvg}%)`,
        att.pct < 75 && `Attendance below 75%`,
        avgMastery < 50 && `Overall mastery still building`,
      ].filter(Boolean) as string[],
      O: [
        notStarted.length > 0 &&
          `${notStarted.length} topic${notStarted.length > 1 ? 's' : ''} not started yet`,
        weak[0] && `Targeted practice can lift weak topics fast`,
        `Stay ahead on upcoming units before finals`,
      ].filter(Boolean) as string[],
      C: [
        att.pct < 82 && `Hold attendance above 75%`,
        detail.tasks.some((t) => t.status === 'todo') && `Pending tasks competing for time`,
        `Higher-order questions in finals`,
      ].filter(Boolean) as string[],
    };
    const myRank = c.rank || 6;
    const LB_NAMES = [
      'Aisha Khan',
      'Rohan Verma',
      'Meera Nair',
      'Karthik R',
      'Sneha Pillai',
      'Arjun Das',
      'Ananya Iyer',
      'Vikram Sethi',
      'Diya Menon',
      'Farhan Ali',
    ];
    const lbTop = [1, 2, 3, 4, 5].map((r) => ({
      rank: r,
      name: LB_NAMES[(h + r) % LB_NAMES.length]!,
      pts: 980 - r * 35 - (h % 12),
      me: false,
    }));
    const lbMe = {
      rank: myRank,
      name: `${STUDENT_FIRST} M. (you)`,
      pts: 980 - myRank * 30 - (h % 9),
      me: true,
    };
    const lbRows = lbTop.some((t) => t.rank === myRank)
      ? lbTop.map((t) => (t.rank === myRank ? lbMe : t))
      : [...lbTop, lbMe];
    return {
      totPct,
      att,
      attTrend,
      allTopics,
      ranked,
      weak,
      notStarted,
      cq,
      practiceAvg,
      participation,
      timeWk,
      timeTotal,
      timeSplit,
      kpis,
      swoc,
      myRank,
      lbRows,
    };
  }, [c, detail, quizzes, tone]);

  const SW = [
    { k: 'S', label: 'Strengths', col: ST.success, soft: ST.successSoft, ic: Icon.trophy },
    { k: 'W', label: 'Weaknesses', col: ST.danger, soft: ST.dangerSoft, ic: Icon.flame },
    { k: 'O', label: 'Opportunities', col: TEAL.solid, soft: TEAL.soft, ic: Icon.target },
    { k: 'C', label: 'Challenges', col: ORANGE.solid, soft: ORANGE.soft, ic: Icon.flag },
  ];
  const medal = (r: number): string | null =>
    r === 1 ? '#E0A100' : r === 2 ? '#9AA0A6' : r === 3 ? '#B06A2C' : null;
  const maxTime = Math.max(...data.timeWk);

  return (
    <View style={[styles.tabPad, { gap: 14 }]}>
      {/* KPIs */}
      <View style={styles.grid2}>
        {data.kpis.map((k, i) => {
          const KI = k.ic;
          return (
            <View
              key={i}
              style={[styles.card, styles.statCard, i === 4 ? { width: '100%' } : null]}
            >
              <View style={styles.row}>
                <KI size={14} color={k.col} />
                <Text style={styles.kpiLabel}>{k.l}</Text>
              </View>
              <View style={[styles.row, { alignItems: 'baseline', gap: 8 }]}>
                <Text style={[styles.kpiValue, { color: k.col }]}>{k.v}</Text>
                <Text style={styles.smallMutedSoft}>{k.s}</Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* Performance */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.trend}
          label="Performance"
          eyebrow="exams & assessments"
          color={tone.solid}
        />
        <View style={[styles.row, { gap: 13, marginBottom: 13 }]}>
          <Ring
            value={data.totPct}
            size={52}
            stroke={6}
            color={gradeColor(data.totPct)}
            track={T.surfaceAlt}
          >
            <Text style={[styles.smallMonoBold, { color: gradeColor(data.totPct) }]}>
              {data.totPct}%
            </Text>
          </Ring>
          <View>
            <Text style={styles.instrName}>Running average</Text>
            <Text style={styles.smallMuted}>
              {detail.grades.length} graded items{c.grade ? ` · projected ${c.grade}` : ''}
            </Text>
          </View>
        </View>
        <View style={{ gap: 10 }}>
          {detail.grades.map((g, i) => {
            const pct = Math.round((g.score / g.max) * 100);
            return (
              <View key={i}>
                <View style={[styles.row, { marginBottom: 5 }]}>
                  <Text style={[styles.gradeName, { flex: 1 }]} numberOfLines={1}>
                    {g.name}
                  </Text>
                  <Text style={styles.smallMonoSoft}>{g.weight}</Text>
                  <Text style={[styles.gradeScore, { color: gradeColor(pct) }]}>
                    {g.score}/{g.max}
                  </Text>
                </View>
                <Bar value={pct} color={gradeColor(pct)} height={6} track={T.surfaceAlt} />
              </View>
            );
          })}
        </View>
      </View>

      {/* Attendance */}
      <View style={styles.card}>
        <SubHead icon={Icon.users} label="Attendance" eyebrow="presence" color={tone.solid} />
        <View style={[styles.row, { gap: 13, marginBottom: 14 }]}>
          <Ring
            value={data.att.pct}
            size={52}
            stroke={6}
            color={data.att.pct >= 75 ? ST.success : ST.danger}
            track={T.surfaceAlt}
          >
            <Text
              style={[styles.smallMonoBold, { color: data.att.pct >= 75 ? ST.success : ST.danger }]}
            >
              {data.att.pct}%
            </Text>
          </Ring>
          <View>
            <Text style={styles.instrName}>
              {data.att.present} of {data.att.total} classes
            </Text>
            <Text style={[styles.smallMuted, data.att.pct < 75 ? { color: ST.danger } : null]}>
              {data.att.pct >= 75 ? 'Above the 75% line' : 'Below the 75% requirement'}
            </Text>
          </View>
        </View>
        <Text style={styles.chartLabel}>WEEKLY TREND</Text>
        <View style={styles.chart}>
          {data.attTrend.map((v, i) => (
            <View key={i} style={styles.chartCol}>
              <View
                style={[
                  styles.chartBar,
                  {
                    height: v * 0.42,
                    backgroundColor: i === data.attTrend.length - 1 ? tone.solid : tone.soft,
                  },
                ]}
              />
              <Text style={styles.chartTick}>W{i + 1}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Topic analysis */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.target}
          label="Topic analysis"
          eyebrow={`${data.ranked.length} studied · ${data.notStarted.length} not started`}
          color={tone.solid}
        />
        <View style={{ gap: 10 }}>
          {data.ranked.slice(0, 6).map((t) => (
            <View key={t.name}>
              <View style={[styles.spread, { marginBottom: 4 }]}>
                <Text
                  style={[styles.gradeName, { flex: 1, fontFamily: FONTS.sansSemibold }]}
                  numberOfLines={1}
                >
                  {t.name}
                </Text>
                <Text style={[styles.smallMono, { color: accColor(t.mastery) }]}>{t.mastery}%</Text>
              </View>
              <Bar value={t.mastery} color={accColor(t.mastery)} height={6} track={T.surfaceAlt} />
            </View>
          ))}
        </View>
        {data.weak[0] ? (
          <Text style={styles.weakNote}>
            Weakest:{' '}
            <Text style={{ color: T.ink, fontFamily: FONTS.sansBold }}>{data.weak[0].name}</Text> —
            a focused practice test would lift this fastest.
          </Text>
        ) : null}
      </View>

      {/* Unit analysis */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.layers}
          label="Unit analysis"
          eyebrow={`${detail.units.filter((u) => u.pct === 100).length}/${detail.units.length} complete`}
          color={tone.solid}
        />
        <View style={{ gap: 11 }}>
          {detail.units.map((u, i) => {
            const cc = u.pct === 100 ? ST.success : u.pct > 0 ? tone.solid : T.mutedSoft;
            return (
              <View key={i}>
                <View style={[styles.spread, { marginBottom: 4 }]}>
                  <Text
                    style={[styles.gradeName, { flex: 1, fontFamily: FONTS.sansSemibold }]}
                    numberOfLines={1}
                  >
                    {u.name}
                    {u.current ? '  •  NOW' : ''}
                  </Text>
                  <Text style={[styles.smallMono, { color: cc }]}>{u.pct}%</Text>
                </View>
                <Bar value={u.pct} color={cc} height={6} track={T.surfaceAlt} />
              </View>
            );
          })}
        </View>
      </View>

      {/* Practice */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.zap}
          label="Practice"
          eyebrow="self-paced readiness"
          color={tone.solid}
        />
        {data.practiceAvg != null ? (
          <View style={[styles.row, { gap: 13, marginBottom: 13 }]}>
            <Ring
              value={data.practiceAvg}
              size={52}
              stroke={6}
              color={accColor(data.practiceAvg)}
              track={T.surfaceAlt}
            >
              <Text style={[styles.smallMonoBold, { color: accColor(data.practiceAvg) }]}>
                {data.practiceAvg}%
              </Text>
            </Ring>
            <View>
              <Text style={styles.instrName}>
                {data.cq.length} test{data.cq.length !== 1 ? 's' : ''} completed
              </Text>
              <Text style={styles.smallMuted}>Average accuracy across attempts</Text>
            </View>
          </View>
        ) : (
          <Text style={[styles.smallMuted, { marginBottom: 13 }]}>
            No completed practice tests yet — a few sets will sharpen your weak topics.
          </Text>
        )}
        <SolidButton
          label="New practice test"
          tone={tone.solid}
          leadingIcon={Icon.plus}
          height={38}
          fontSize={13}
          onPress={() => {
            showToast('Opening practice');
            goTab('practice');
          }}
        />
      </View>

      {/* Time spent */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.clock}
          label="Time spent"
          eyebrow={`${data.timeTotal} hrs · last 6 weeks`}
          color={tone.solid}
        />
        <View style={[styles.chart, { height: 58, marginBottom: 13 }]}>
          {data.timeWk.map((v, i) => (
            <View key={i} style={styles.chartCol}>
              <View
                style={[
                  styles.chartBar,
                  {
                    height: (v / maxTime) * 46,
                    backgroundColor: i === data.timeWk.length - 1 ? tone.solid : tone.soft,
                    maxWidth: 24,
                  },
                ]}
              />
              <Text style={styles.chartTick}>W{i + 1}</Text>
            </View>
          ))}
        </View>
        <View style={styles.splitBar}>
          {data.timeSplit.map((s, i) => (
            <View key={i} style={{ flex: s.v, backgroundColor: s.col }} />
          ))}
        </View>
        <View style={styles.splitLegend}>
          {data.timeSplit.map((s, i) => (
            <View key={i} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: s.col }]} />
              <Text style={styles.legendText}>{s.l}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Participation */}
      <View style={styles.card}>
        <SubHead icon={Icon.bell} label="Participation" eyebrow="engagement" color={tone.solid} />
        <View style={styles.grid2}>
          {[
            { v: data.participation.posts, l: 'Discussion posts', ic: Icon.edit },
            { v: data.participation.doubts, l: 'Doubts asked', ic: Icon.bulb },
            { v: data.participation.answers, l: 'Peer answers', ic: Icon.users },
            { v: `${data.participation.pollRate}%`, l: 'Poll response', ic: Icon.check },
          ].map((m, i) => {
            const MI = m.ic;
            return (
              <View key={i} style={styles.partCell}>
                <MI size={14} color={tone.solid} />
                <Text style={styles.partValue}>{m.v}</Text>
                <Text style={styles.partLabel}>{m.l}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Class leaderboard */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.trophy}
          label="Class leaderboard"
          eyebrow={`you're #${data.myRank} of 24`}
          color={tone.solid}
        />
        <View style={{ gap: 6 }}>
          {data.lbRows.map((r, i) => {
            const md = medal(r.rank);
            return (
              <View
                key={i}
                style={[
                  styles.lbRow,
                  {
                    backgroundColor: r.me ? tone.soft : T.surfaceAlt,
                    borderColor: r.me ? `${tone.solid}55` : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.lbRank, { color: md ?? (r.me ? tone.ink : T.muted) }]}>
                  {r.rank}
                </Text>
                <Avatar
                  initials={r.name
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')}
                  size={27}
                />
                <Text
                  style={[styles.lbName, { fontFamily: r.me ? FONTS.sansBold : FONTS.sansMedium }]}
                  numberOfLines={1}
                >
                  {r.name}
                </Text>
                {md ? <Icon.trophy size={12} color={md} /> : null}
                <Text style={[styles.lbPts, { color: r.me ? tone.ink : T.muted }]}>
                  {r.pts} pts
                </Text>
              </View>
            );
          })}
        </View>
        <Touchable
          accessibilityLabel="View full leaderboard"
          onPress={openLb}
          style={styles.lbViewBtn}
        >
          <Text style={[styles.lbViewText, { color: tone.ink }]}>View full leaderboard</Text>
          <Icon.arrowRight size={13} color={tone.solid} />
        </Touchable>
        <Text style={[styles.smallMutedSoft, { marginTop: 9 }]}>
          Points come from practice, decks studied and attendance in this subject.
        </Text>
      </View>

      {/* SWOC */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.layers}
          label="SWOC analysis"
          eyebrow="strengths · weaknesses · opportunities · challenges"
          color={tone.solid}
        />
        <View style={styles.swocGrid}>
          {SW.map((qd) => {
            const items = data.swoc[qd.k] ?? [];
            const QI = qd.ic;
            return (
              <View key={qd.k} style={styles.swocCell}>
                <View
                  style={[
                    styles.swocHead,
                    { backgroundColor: qd.soft, borderBottomColor: `${qd.col}22` },
                  ]}
                >
                  <View style={styles.swocHeadIcon}>
                    <QI size={12} color={qd.col} />
                  </View>
                  <Text style={styles.swocLabel}>{qd.label}</Text>
                  <Text style={[styles.swocCount, { color: qd.col }]}>{items.length || ''}</Text>
                </View>
                <View style={styles.swocBody}>
                  {items.length ? (
                    items.slice(0, 3).map((it, i) => (
                      <View key={i} style={styles.swocItem}>
                        <View style={[styles.swocDot, { backgroundColor: qd.col }]} />
                        <Text style={styles.swocText}>{it}</Text>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.smallMutedSoft}>Nothing notable yet.</Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* Course outcomes */}
      <View style={styles.card}>
        <SubHead
          icon={Icon.grad}
          label="Course outcomes"
          eyebrow="CO attainment"
          color={tone.solid}
        />
        <View style={{ gap: 12 }}>
          {detail.outcomes.map((o, i) => (
            <View key={i}>
              <View style={[styles.coRow, { marginBottom: 6 }]}>
                <Text style={[styles.coCode, { color: tone.ink, backgroundColor: tone.soft }]}>
                  {o.code}
                </Text>
                <Text style={styles.coText}>{o.text}</Text>
                <Text style={[styles.smallMono, { color: gradeColor(o.attainment) }]}>
                  {o.attainment}%
                </Text>
              </View>
              <Bar
                value={o.attainment}
                color={gradeColor(o.attainment)}
                height={5}
                track={T.surfaceAlt}
              />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tabPad: { paddingHorizontal: 14, paddingVertical: 14, paddingBottom: 30, gap: 14 },
  tabLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  // hero
  hero: { paddingHorizontal: 14, paddingBottom: 14, overflow: 'hidden' },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  heroBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarText: { fontFamily: FONTS.monoBold, fontSize: 15, color: '#fff' },
  heroCode: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.9)',
  },
  heroName: { fontSize: 18, fontFamily: FONTS.sansBold, color: '#fff', lineHeight: 21 },
  heroRing: { fontSize: 11.5, fontFamily: FONTS.monoBold, color: '#fff' },
  // tabs
  tabBarWrap: { backgroundColor: T.surface, borderBottomWidth: 1, borderBottomColor: T.line },
  tabBar: { paddingHorizontal: 8 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: { fontSize: 13 },
  tabBadge: {
    backgroundColor: ORANGE.solid,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  tabBadgeText: { fontSize: 9.5, fontFamily: FONTS.monoBold, color: inkOn(ORANGE.solid) },
  // shared text
  eyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  cardHeadText: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  miniIcon: {
    width: 27,
    height: 27,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallMuted: { fontSize: 11.5, color: T.muted },
  smallMutedSoft: { fontSize: 10.5, color: T.mutedSoft, fontFamily: FONTS.mono },
  smallMono: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  smallMonoBold: { fontSize: 11, fontFamily: FONTS.monoBold },
  smallMonoSoft: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  link: { fontSize: 11.5, fontFamily: FONTS.sansSemibold },
  viewLink: { fontSize: 11, fontFamily: FONTS.sansSemibold },
  miniHead: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  // announce
  announce: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: ORANGE.soft,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  announceIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  announceTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  announceWhen: { fontSize: 10.5, fontFamily: FONTS.mono },
  announceBody: { fontSize: 12, color: T.muted, lineHeight: 18, marginTop: 3 },
  // resume
  resume: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  resumeIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumeKicker: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  resumeTopic: {
    fontSize: 14.5,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    marginTop: 2,
    lineHeight: 18,
  },
  resumeUnit: { fontSize: 11.5, marginTop: 1 },
  nextTopic: {
    fontSize: 14,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    marginTop: 8,
    marginBottom: 10,
  },
  // due
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 },
  dueDot: { width: 7, height: 7, borderRadius: 4 },
  dueTitle: { flex: 1, fontSize: 12.5, color: T.ink },
  dueEnd: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: ST.danger },
  // stats grid
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { width: '47.5%', paddingVertical: 12, paddingHorizontal: 13 },
  statV: { fontSize: 18, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 6 },
  statL: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  // slipping
  slipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  slipTopic: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  // mastery rows
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  mName: { flex: 1, fontSize: 12, color: T.ink },
  mPct: { fontSize: 11, fontFamily: FONTS.monoBold, minWidth: 32, textAlign: 'right' },
  // spotlight
  spotCard: { width: 240, gap: 8 },
  spotKind: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  spotTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 17 },
  spotDesc: { fontSize: 11.5, color: T.muted, lineHeight: 17 },
  // instructor
  instrName: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  smallMonoSoftAlt: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  schedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
  },
  schedDay: { width: 38, fontFamily: FONTS.monoBold, fontSize: 11.5 },
  schedTime: { flex: 1, fontSize: 12, color: T.ink },
  schedMode: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  // study
  unitBarWrap: { backgroundColor: T.surface, borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  unitBar: { gap: 7, paddingVertical: 12, paddingHorizontal: 14 },
  unitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  unitChipNum: {
    width: 18,
    height: 18,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitChipNumText: { fontSize: 9, fontFamily: FONTS.monoBold },
  unitChipText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  studyBody: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 30 },
  studyH2: { fontSize: 17, fontFamily: FONTS.serif, color: T.ink, ...serifBold(T.ink) },
  currentPill: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  facMats: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginBottom: 18,
  },
  fromFaculty: {
    marginLeft: 'auto',
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    backgroundColor: '#fff',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  matRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 12,
  },
  matIcon: { borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  matTitle: { fontSize: 12.5, fontFamily: FONTS.sansMedium, color: T.ink, flexShrink: 1 },
  newPill: {
    fontSize: 8,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: '#fff',
    backgroundColor: ST.danger,
    paddingVertical: 1,
    paddingHorizontal: 5,
    borderRadius: 4,
    overflow: 'hidden',
  },
  deckCard: { width: '47.5%', borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  deckStripe: { height: 4 },
  deckInner: { paddingVertical: 12, paddingHorizontal: 12, gap: 9, flex: 1 },
  deckIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckTag: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    paddingVertical: 3,
    paddingHorizontal: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  deckTagPlain: { fontSize: 9, fontFamily: FONTS.mono, color: T.mutedSoft },
  deckName: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 17 },
  deckCta: { fontSize: 11.5, fontFamily: FONTS.sansBold },
  // tasks
  groupLabel: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  groupCount: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  taskCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  taskTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  taskIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskTitle: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  taskStatus: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
    overflow: 'hidden',
  },
  opensText: { fontSize: 11, fontFamily: FONTS.monoBold },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  dueChipText: { fontSize: 11, fontFamily: FONTS.monoBold },
  gradedScore: { fontFamily: FONTS.monoBold, fontSize: 14, color: ST.success },
  inPlanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ST.successSoft,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 9,
  },
  inPlannerText: { fontSize: 11, fontFamily: FONTS.monoBold, color: ST.success },
  planBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  planBtnText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  // practice
  practiceHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  practiceHintText: { flex: 1, fontSize: 11.5, color: T.ink, lineHeight: 18 },
  qzStatus: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  qzTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 18 },
  qzCorrect: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  recTitle: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink, lineHeight: 16 },
  focusPill: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
    overflow: 'hidden',
  },
  lbEntry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
    overflow: 'hidden',
  },
  lbEntryIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lbEntryTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: '#fff' },
  lbEntrySub: { fontSize: 11, color: 'rgba(255,255,255,0.9)' },
  // analytics
  kpiLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  kpiValue: { fontSize: 22, fontFamily: FONTS.monoBold, marginTop: 5, letterSpacing: -0.5 },
  gradeName: { fontSize: 12.5, color: T.ink },
  gradeScore: { fontSize: 11.5, fontFamily: FONTS.monoBold, minWidth: 48, textAlign: 'right' },
  chartLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, height: 50 },
  chartCol: { flex: 1, alignItems: 'center', gap: 4 },
  chartBar: { width: '100%', maxWidth: 26, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  chartTick: { fontSize: 8, fontFamily: FONTS.mono, color: T.mutedSoft },
  weakNote: {
    marginTop: 12,
    fontSize: 11.5,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    lineHeight: 18,
  },
  splitBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    marginBottom: 9,
  },
  splitLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 2 },
  legendText: { fontSize: 10, fontFamily: FONTS.mono, color: T.muted },
  partCell: {
    width: '47.5%',
    backgroundColor: T.surfaceAlt,
    borderRadius: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  partValue: { fontSize: 20, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 5 },
  partLabel: { fontSize: 10, color: T.mutedSoft, marginTop: 1 },
  lbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  lbRank: { width: 22, textAlign: 'center', fontFamily: FONTS.monoBold, fontSize: 13 },
  lbName: { flex: 1, fontSize: 12.5, color: T.ink },
  lbPts: { fontSize: 11.5, fontFamily: FONTS.monoBold },
  lbViewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  lbViewText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  swocGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  swocCell: {
    width: '47.5%',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    overflow: 'hidden',
  },
  swocHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  swocHeadIcon: {
    width: 21,
    height: 21,
    borderRadius: 6,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swocLabel: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink },
  swocCount: { marginLeft: 'auto', fontSize: 9.5, fontFamily: FONTS.monoBold },
  swocBody: { paddingVertical: 9, paddingHorizontal: 11 },
  swocItem: { flexDirection: 'row', gap: 7, marginBottom: 7 },
  swocDot: { width: 5, height: 5, borderRadius: 3, marginTop: 5 },
  swocText: { flex: 1, fontSize: 11.5, color: T.ink, lineHeight: 16 },
  coRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  coCode: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  coText: { flex: 1, fontSize: 11.5, color: T.ink, lineHeight: 16 },
});
