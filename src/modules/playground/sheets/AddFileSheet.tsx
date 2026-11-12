// "Add a data file" sheet — the prototype's `sheet === 'add'`.
//
// ⚠️ PLATFORM: the prototype's hidden `<input type="file">` has no RN equivalent; the upload goes
// through `expo-document-picker`, which is the app-wide native picker on BOTH platforms
// (CONVENTIONS → "Native inputs"). Same 1 MB ceiling as the design.
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { Card, Sheet } from '../components';
import { FONTS, ST, T } from '../theme';
import type { DataFile } from '../types';

export const AddFileSheet = ({
  openFile,
  onClose,
  onNewTextFile,
  onUpload,
  onRemove,
  fileError,
}: {
  /** The file tab currently open, if any — only then can it be removed from here. */
  openFile: DataFile | undefined;
  onClose: () => void;
  onNewTextFile: () => void;
  onUpload: () => void;
  onRemove: (f: DataFile) => void;
  fileError: string | null;
}): JSX.Element => (
  <Sheet
    title="Add a data file"
    sub="Your program can open it by name, or use it as input"
    onClose={onClose}
  >
    <View style={styles.list}>
      <Touchable accessibilityLabel="New text file" onPress={onNewTextFile}>
        <Card style={styles.row}>
          <View style={styles.icon}>
            <Icon.file size={16} color={T.muted} />
          </View>
          <View>
            <Text style={styles.title}>New text file</Text>
            <Text style={styles.desc}>Type the data yourself</Text>
          </View>
        </Card>
      </Touchable>

      <Touchable accessibilityLabel="Upload from phone" onPress={onUpload}>
        <Card style={styles.row}>
          <View style={styles.icon}>
            <Icon.upload size={16} color={T.muted} />
          </View>
          <View>
            <Text style={styles.title}>Upload from phone</Text>
            <Text style={styles.desc}>.txt .csv .json .in · up to 1 MB</Text>
          </View>
        </Card>
      </Touchable>

      {openFile ? (
        <Touchable
          accessibilityLabel={`Remove ${openFile.name}`}
          onPress={() => onRemove(openFile)}
          style={styles.removeRow}
        >
          <Icon.trash size={14} color={ST.danger} />
          <Text style={styles.removeText}>Remove {openFile.name}</Text>
        </Touchable>
      ) : null}

      {fileError ? <Text style={styles.error}>{fileError}</Text> : null}
    </View>
  </Sheet>
);

const styles = StyleSheet.create({
  list: { gap: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  desc: { fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: T.muted },
  removeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  removeText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: ST.danger },
  error: { fontFamily: FONTS.sans, fontSize: 12.5, color: ST.danger },
});
