import React, { useEffect, useState } from 'react';
import { emojiPicture } from '../lib/emoji';
import { useWeave } from '../state/store';

/** A picture emoji of this server. Until it is there, and when it is gone, its name stands in its place. */
export const OwnEmoji: React.FC<{ id: string; name: string }> = ({ id, name }) => {
  const { session } = useWeave();
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!session) return;
    let gone = false;
    emojiPicture(session.baseUrl, session.token, id).then((url) => !gone && setSrc(url), () => undefined);
    return () => {
      gone = true;
    };
  }, [id, session]);
  return src ? <img className="own-emoji" src={src} alt={`:${name}:`} title={`:${name}:`} /> : <span>:{name}:</span>;
};
