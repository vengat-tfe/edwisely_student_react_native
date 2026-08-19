// The PHQ-9 check-in questionnaire body — reused by the request wizard's
// check-in step and the standalone Phq9Sheet (prototype PHQ9Form).
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { PHQ9_ITEMS, PHQ9_OPTIONS } from '../counsellingConstants';
import { C, FONTS, ST, T } from '../theme';
import { ConfidentialNote } from './ConfidentialNote';
import { SupportPanel } from './SupportPanel';

export interface Phq9Answers {
  [itemId: string]: number;
}

/** Every item answered — shared by the standalone check-in sheet and the
 * request wizard's check-in step so both agree on "complete" identically. */
export const isPhq9Complete = (answers: Phq9Answers): boolean =>
  PHQ9_ITEMS.every((it) => answers[it.id] != null);

export const Phq9Form = ({
  answers,
  onAnswer,
  onSkip,
  skipped,
  counsellorName,
}: {
  answers: Phq9Answers;
  onAnswer: (itemId: string, value: number) => void;
  onSkip: () => void;
  skipped: boolean;
  counsellorName: string;
}): JSX.Element => {
  const flagged = (answers.q9 ?? 0) > 0;
  return (
    <View style={{ gap: 13 }}>
      <Text style={styles.intro}>
        Over the <Text style={styles.introBold}>last 2 weeks</Text>, how often have you been
        bothered by these? There are no right answers, and this is not a test or a diagnosis — it
        just helps {counsellorName} know where to start.
      </Text>
      <ConfidentialNote>
        Only your counsellor sees these answers. They are not part of your academic record.
      </ConfidentialNote>
      {skipped ? (
        <View style={styles.skippedBox}>
          <Text style={styles.skippedText}>
            You&apos;ve skipped this for now — that&apos;s completely fine. Your request goes
            through exactly the same way.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 9 }}>
          {PHQ9_ITEMS.map((it, i) => {
            const val = answers[it.id];
            const highlight = it.sensitive && flagged;
            return (
              <View
                key={it.id}
                style={[
                  styles.item,
                  {
                    borderColor: highlight ? `${ST.info}44` : T.lineSoft,
                    backgroundColor: highlight ? ST.infoSoft : T.surface,
                  },
                ]}
              >
                <View style={styles.itemHead}>
                  <Text style={styles.itemIndex}>{i + 1}</Text>
                  <Text style={styles.itemText}>{it.text}</Text>
                </View>
                <View style={styles.optionsRow}>
                  {PHQ9_OPTIONS.map((o) => {
                    const on = val === o.v;
                    return (
                      <Touchable
                        key={o.v}
                        accessibilityLabel={o.label}
                        onPress={() => onAnswer(it.id, o.v)}
                        style={[
                          styles.option,
                          {
                            borderColor: on ? C.plum.solid : T.line,
                            backgroundColor: on ? C.plum.soft : T.surface,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.optionText,
                            {
                              color: on ? C.plum.ink : T.muted,
                              fontFamily: on ? FONTS.sansBold : FONTS.sansSemibold,
                            },
                          ]}
                        >
                          {o.label}
                        </Text>
                      </Touchable>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </View>
      )}
      {flagged && !skipped ? (
        <>
          <SupportPanel />
          <View style={styles.flaggedNote}>
            <Text style={styles.flaggedNoteText}>
              Thank you for being honest — that takes courage. Your request will be marked{' '}
              <Text style={styles.flaggedNoteBold}>Priority</Text> so {counsellorName} sees it
              first.
            </Text>
          </View>
        </>
      ) : null}
      {!skipped ? (
        <Touchable accessibilityLabel="Skip for now" onPress={onSkip} style={styles.skipBtn}>
          <Text style={styles.skipBtnText}>Skip for now</Text>
        </Touchable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  intro: { fontSize: 12, color: T.muted, lineHeight: 19 },
  introBold: { color: T.ink, fontFamily: FONTS.sansBold },
  skippedBox: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  skippedText: { fontSize: 12, color: T.muted, lineHeight: 18 },
  item: { borderWidth: 1, borderRadius: 13, paddingVertical: 11, paddingHorizontal: 12 },
  itemHead: { flexDirection: 'row', gap: 8, marginBottom: 9 },
  itemIndex: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: T.mutedSoft, marginTop: 2 },
  itemText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 18 },
  optionsRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  option: {
    flexGrow: 1,
    flexBasis: '46%',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 9,
    alignItems: 'center',
  },
  optionText: { fontSize: 11.5, lineHeight: 15, textAlign: 'center' },
  flaggedNote: {
    backgroundColor: C.plum.soft,
    borderWidth: 1,
    borderColor: `${C.plum.solid}33`,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  flaggedNoteText: { fontSize: 12, color: T.muted, lineHeight: 19 },
  flaggedNoteBold: { color: T.ink, fontFamily: FONTS.sansBold },
  skipBtn: {
    height: 34,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtnText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
});
