/** True for a property that holds what to do (OnSelect, OnChange, OnTimerEnd) and not a value. */
export const isBehavior = (property: string): boolean => /^On[A-Z]/.test(property);
