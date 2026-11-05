// Realtime (§8): one mount-scoped Centrifugo channel per class for the next ~10 upcoming classes.
// Rendered once from the module navigator (routes.tsx) so the channels survive List ↔ Detail pushes.
// Hooks can't be called in a loop, so each channel is its own tiny null-rendering component.
import { memo } from 'react';

import { useChannelClassIds, useLiveClassChannel } from '../hooks/useLiveClass';

const ClassChannel = memo(function ClassChannel({ id }: { id: number }): null {
  useLiveClassChannel(id);
  return null;
});

export const LiveClassChannels = (): JSX.Element => {
  const ids = useChannelClassIds();
  return (
    <>
      {ids.map((id) => (
        <ClassChannel key={id} id={id} />
      ))}
    </>
  );
};
