import React from 'react';

/**
 * How large a control's `Size` is drawn. 1 draws it in pixels. Power Apps reads
 * it as points, a third larger (POINTS), which shows where text would be cut off.
 */
export const POINTS = 4 / 3;
export const TextScaleContext = React.createContext(1);
export const useTextScale = () => React.useContext(TextScaleContext);
