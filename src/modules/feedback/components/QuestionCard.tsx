// One question: type label + text (+ required *) + the field for its kind. All eight kinds
// render their FULL option set in read-only mode too, so Review shows every choice with
// the answer highlighted (web QuestionCard.tsx + components/fields/*).
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Touchable } from '@core/components';

import {
  COMMENT_MAX,
  FB_DEFAULT_MAX_SCALE,
  FB_DEFAULT_MIN_SCALE,
  FB_LIKERT_LABELS,
  FB_SCALE_HI,
  FB_SCALE_LO,
  FB_TYPE_LABELS,
  SHORT_MAX,
} from '../data';
import { Icon } from '../Icons';
import { FONTS, inkOn, PRIMARY, PRIMARY_TINT, ST, T } from '../theme';
import {
  emptyAnswer,
  type AnswerDraft,
  type FeedbackOption,
  type FeedbackQuestion,
} from '../types';

import { OptionRow, OrphanRow } from './FeedbackUIKit';

// ── scale: min..max button grid ──
const ScaleField = ({
  value,
  onChange,
  readOnly,
  min,
  max,
}: {
  value: number | null;
  onChange: (v: number) => void;
  readOnly?: boolean;
  min: number;
  max: number;
}): JSX.Element => {
  // Coerce: a range that ever arrives as a string would compare lexicographically.
  const lo = Number.isFinite(Number(min)) ? Math.trunc(Number(min)) : FB_DEFAULT_MIN_SCALE;
  const hi = Number.isFinite(Number(max)) ? Math.trunc(Number(max)) : FB_DEFAULT_MAX_SCALE;
  const steps: number[] = [];
  for (let n = lo; n <= hi; n++) steps.push(n);
  return (
    <View>
      <View style={styles.scaleGrid}>
        {steps.map((n) => {
          const on = value === n;
          return (
            <Touchable
              key={n}
              accessibilityLabel={String(n)}
              disabled={readOnly}
              onPress={() => onChange(n)}
              style={[
                styles.scaleBtn,
                {
                  borderColor: on ? PRIMARY.solid : T.line,
                  backgroundColor: on ? PRIMARY.solid : T.surface,
                },
              ]}
            >
              <Text style={[styles.scaleNum, { color: on ? inkOn(PRIMARY.solid) : T.muted }]}>
                {n}
              </Text>
            </Touchable>
          );
        })}
      </View>
      <View style={styles.scaleEnds}>
        <Text style={styles.scaleEnd}>{FB_SCALE_LO}</Text>
        <Text style={styles.scaleEnd}>{FB_SCALE_HI}</Text>
      </View>
    </View>
  );
};

// ── rating: 5 stars, half steps (left half of a star = n − 0.5) ──
const STAR = 'M12 3.2l2.6 5.7 6.2.7-4.6 4.2 1.2 6.1L12 16.9 6.4 19.9l1.2-6.1L3 9.6l6.2-.7z';
const STAR_SIZE = 28;

const Star = ({ fill }: { fill: number }): JSX.Element => {
  const pct = Math.max(0, Math.min(1, fill));
  return (
    <View style={{ width: STAR_SIZE, height: STAR_SIZE }}>
      <Svg width={STAR_SIZE} height={STAR_SIZE} viewBox="0 0 24 24">
        <Path d={STAR} fill="none" stroke={T.line} strokeWidth={1.5} strokeLinejoin="round" />
      </Svg>
      {pct > 0 ? (
        <View style={[styles.starFill, { width: STAR_SIZE * pct }]}>
          <Svg width={STAR_SIZE} height={STAR_SIZE} viewBox="0 0 24 24">
            <Path
              d={STAR}
              fill={PRIMARY.solid}
              stroke={PRIMARY.solid}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      ) : null}
    </View>
  );
};

const StarField = ({
  value,
  onChange,
  readOnly,
}: {
  value: number | null;
  onChange: (v: number) => void;
  readOnly?: boolean;
}): JSX.Element => (
  <View style={styles.starRow}>
    {[1, 2, 3, 4, 5].map((n) => (
      <View key={n} style={{ width: STAR_SIZE, height: STAR_SIZE }}>
        <Star fill={value == null ? 0 : value - (n - 1)} />
        <View style={[StyleSheet.absoluteFill, styles.starHalves]}>
          <Touchable
            accessibilityLabel={`${n - 0.5} stars`}
            disabled={readOnly}
            onPress={() => onChange(n - 0.5)}
            style={styles.flex1}
          />
          <Touchable
            accessibilityLabel={`${n} stars`}
            disabled={readOnly}
            onPress={() => onChange(n)}
            style={styles.flex1}
          />
        </View>
      </View>
    ))}
    {value != null ? <Text style={styles.starValue}>{value}/5</Text> : null}
  </View>
);

// ── likert: five fixed labels, value 1..5 ──
const LikertField = ({
  value,
  onChange,
  readOnly,
}: {
  value: number | null;
  onChange: (v: number) => void;
  readOnly?: boolean;
}): JSX.Element => (
  <View>
    {FB_LIKERT_LABELS.map((l, i) => (
      <OptionRow
        key={l}
        selected={value === i + 1}
        square={false}
        label={l}
        onPress={() => onChange(i + 1)}
        readOnly={readOnly}
      />
    ))}
  </View>
);

// ── single / multi: option list (radio / checkbox) ──
const ChoiceField = ({
  multi,
  value,
  onChange,
  options,
  readOnly,
}: {
  multi: boolean;
  value: string[];
  onChange: (ids: string[]) => void;
  options: FeedbackOption[];
  readOnly?: boolean;
}): JSX.Element => {
  // A selected id not in the resolved set = an answer citing a removed option (option_id
  // deliberately has no FK) — still shown so the answer never silently disappears.
  const orphans = readOnly
    ? value.filter((id) => !options.some((o) => String(o.option_id) === id))
    : [];
  return (
    <View>
      {options.map((o) => {
        const id = String(o.option_id);
        const on = value.includes(id);
        return (
          <OptionRow
            key={id}
            selected={on}
            square={multi}
            label={o.option_text}
            readOnly={readOnly}
            onPress={() =>
              onChange(multi ? (on ? value.filter((x) => x !== id) : [...value, id]) : [id])
            }
          />
        );
      })}
      {orphans.map((id) => (
        <OrphanRow key={id} square={multi} />
      ))}
    </View>
  );
};

// ── yes / no ──
const YesNoField = ({
  value,
  onChange,
  readOnly,
}: {
  value: number | null;
  onChange: (v: number) => void;
  readOnly?: boolean;
}): JSX.Element => (
  <View style={styles.yesNoRow}>
    {[
      { label: 'Yes', v: 1 },
      { label: 'No', v: 0 },
    ].map(({ label, v }) => {
      const on = value === v;
      return (
        <Touchable
          key={label}
          accessibilityLabel={label}
          disabled={readOnly}
          onPress={() => onChange(v)}
          style={[
            styles.yesNoBtn,
            {
              borderColor: on ? PRIMARY.solid : T.line,
              backgroundColor: on ? PRIMARY_TINT : T.surface,
            },
          ]}
        >
          {on ? <Icon.check size={15} color={PRIMARY.ink} strokeWidth={2} /> : null}
          <Text style={[styles.yesNoText, { color: on ? PRIMARY.ink : T.muted }]}>{label}</Text>
        </Touchable>
      );
    })}
  </View>
);

// ── short / text: free text with a counter ──
const TextField = ({
  value,
  onChange,
  readOnly,
  max,
  placeholder,
  onBlur,
}: {
  value: string | null;
  onChange: (v: string) => void;
  readOnly?: boolean;
  max: number;
  placeholder: string;
  onBlur?: () => void;
}): JSX.Element => {
  const str = value ?? '';
  if (readOnly) {
    return (
      <View style={styles.readText}>
        {str.trim() ? (
          <Text style={styles.readTextValue}>{str.trim()}</Text>
        ) : (
          <Text style={styles.notAnswered}>Not answered</Text>
        )}
      </View>
    );
  }
  return (
    <View>
      <TextInput
        value={str}
        onChangeText={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={T.mutedSoft}
        maxLength={max}
        multiline
        textAlignVertical="top"
        style={styles.textInput}
      />
      <Text style={styles.counter}>
        {str.length}/{max}
      </Text>
    </View>
  );
};

export const QuestionCard = ({
  question: q,
  draft,
  readOnly,
  hasError,
  onChange,
  onTextBlur,
}: {
  question: FeedbackQuestion;
  draft: AnswerDraft;
  readOnly?: boolean;
  hasError?: boolean;
  onChange: (d: AnswerDraft) => void;
  onTextBlur?: () => void;
}): JSX.Element => {
  const setValue = (v: number): void => onChange({ ...emptyAnswer(), value: v });
  const setIds = (ids: string[]): void => onChange({ ...emptyAnswer(), option_ids: ids });
  const setText = (t: string): void => onChange({ ...emptyAnswer(), text: t });

  const field = (): JSX.Element | null => {
    switch (q.type) {
      case 'scale':
        return (
          <ScaleField
            value={draft.value}
            onChange={setValue}
            readOnly={readOnly}
            min={q.min_scale ?? FB_DEFAULT_MIN_SCALE}
            max={q.max_scale ?? FB_DEFAULT_MAX_SCALE}
          />
        );
      case 'likert':
        return <LikertField value={draft.value} onChange={setValue} readOnly={readOnly} />;
      case 'rating':
        return <StarField value={draft.value} onChange={setValue} readOnly={readOnly} />;
      case 'single':
      case 'multi':
        return (
          <ChoiceField
            multi={q.type === 'multi'}
            value={draft.option_ids ?? []}
            onChange={setIds}
            options={q.options ?? []}
            readOnly={readOnly}
          />
        );
      case 'yesno':
        return <YesNoField value={draft.value} onChange={setValue} readOnly={readOnly} />;
      case 'short':
        return (
          <TextField
            value={draft.text}
            onChange={setText}
            readOnly={readOnly}
            max={SHORT_MAX}
            placeholder="Type a word or two"
            onBlur={onTextBlur}
          />
        );
      case 'text':
        return (
          <TextField
            value={draft.text}
            onChange={setText}
            readOnly={readOnly}
            max={COMMENT_MAX}
            placeholder="Optional — tell us more"
            onBlur={onTextBlur}
          />
        );
      default:
        return null;
    }
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: hasError ? ST.dangerSoft : T.surface,
          borderColor: hasError ? ST.dangerLine : T.line,
        },
      ]}
    >
      <Text style={styles.typeLabel}>{FB_TYPE_LABELS[q.type]}</Text>
      <Text style={styles.qText}>
        {q.question}
        {!readOnly && q.is_required === 1 ? <Text style={styles.req}> *</Text> : null}
      </Text>
      {field()}
    </View>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  card: { borderWidth: 1, borderRadius: 14, paddingVertical: 15, paddingHorizontal: 16 },
  typeLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  qText: {
    fontSize: 14.5,
    lineHeight: 21,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    marginBottom: 13,
  },
  req: { color: ST.danger },
  scaleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scaleBtn: {
    // Fixed width, NO flexGrow: a grow factor made a button that wrapped onto its own row
    // (e.g. the 7th of a 3–9 scale on a narrow phone) stretch across the whole line.
    width: 40,
    height: 46,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleNum: { fontFamily: FONTS.monoBold, fontSize: 14.5 },
  scaleEnds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 },
  scaleEnd: { fontSize: 10.5, fontFamily: FONTS.sans, color: T.mutedSoft },
  starRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  starFill: { position: 'absolute', top: 0, left: 0, bottom: 0, overflow: 'hidden' },
  starHalves: { flexDirection: 'row' },
  starValue: { marginLeft: 4, fontFamily: FONTS.monoBold, fontSize: 13, color: PRIMARY.ink },
  yesNoRow: { flexDirection: 'row', gap: 10 },
  yesNoBtn: {
    flex: 1,
    height: 46,
    borderRadius: 11,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  yesNoText: { fontSize: 14.5, fontFamily: FONTS.sansSemibold },
  readText: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  readTextValue: { fontSize: 13.5, lineHeight: 20, fontFamily: FONTS.sans, color: T.ink },
  notAnswered: {
    fontSize: 13.5,
    lineHeight: 20,
    fontFamily: FONTS.sans,
    fontStyle: 'italic',
    color: T.mutedSoft,
  },
  textInput: {
    minHeight: 84,
    maxHeight: 160,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    backgroundColor: T.surface,
    paddingTop: 11,
    paddingBottom: 11,
    paddingHorizontal: 13,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: FONTS.sans,
    color: T.ink,
  },
  counter: {
    alignSelf: 'flex-end',
    marginTop: 5,
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
  },
});
