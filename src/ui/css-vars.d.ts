import 'react';

// Variables CSS passées en style inline (ex. `--i` pour l'entrée décalée).
declare module 'react' {
  // Augmentation de module : l'interface doit rester vide pour fusionner avec celle de React.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface CSSProperties extends Record<`--${string}`, string | number | undefined> {}
}
