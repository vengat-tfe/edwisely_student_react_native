// Generic cold join — enter the code or scan the QR; resolves to the right kind
// of live session (1:1 with the prototype's JoinSessionScreen). This is the
// module's entry screen, reached from the dashboard "Join Code" tile.
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { JoinPanel, PageHeader, ScreenWash } from '../components';
import { SURVEY } from '../data/liveTeaching';
import { ORANGE } from '../theme';
import type { LiveInteractiveTeachingStackParamList } from '../types';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;

export const JoinSessionScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const tone = ORANGE;

  const onJoin = (code: string): void => {
    if (code.trim().toUpperCase() === SURVEY.code) navigation.navigate('SurveyLobby');
    else navigation.navigate('LessonLobby');
  };

  return (
    <View style={{ flex: 1 }}>
      <ScreenWash soft={tone.soft} />
      <PageHeader
        title="Join a live session"
        subtitle="Enter the code or scan the QR"
        onBack={() => navigation.goBack()}
        tone={tone}
      />
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <JoinPanel
          tone={tone}
          icon="chat"
          title="Join a live session"
          desc="When your faculty starts a live poll or class quiz, scan the QR on screen or enter the code. You'll see what it is once you're in."
          submitLabel="Join"
          onScan={() => navigation.navigate('LessonLobby')}
          onJoin={onJoin}
        />
      </KeyboardAwareScrollView>
    </View>
  );
};
