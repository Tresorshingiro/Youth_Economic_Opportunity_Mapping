import { describe, expect, it } from 'vitest';
import { NEET_CLASSES, RATE_CLASSES, classIndex, fixedClassItems } from './rateClasses';

describe('RATE_CLASSES (unemployment map)', () => {
  it('is green, light yellow, yellow and red in steps of 5 points from 5% to 25%', () => {
    expect(RATE_CLASSES.map((c) => [c.min, c.max])).toEqual([[5, 10], [10, 15], [15, 20], [20, 25]]);
    expect(RATE_CLASSES.map((c) => c.color)).toEqual(['#22c55e', '#fef08a', '#facc15', '#dc2626']);
  });

  it('puts a boundary value in the class above it, and keeps the end classes open', () => {
    expect([4, 5, 9.9, 10, 14.9, 15, 20, 24.9, 25, 40].map((v) => classIndex(RATE_CLASSES, v)))
      .toEqual([0, 0, 0, 1, 1, 2, 3, 3, 3, 3]);
  });

  it('labels the classes as set when every value is inside them', () => {
    expect(fixedClassItems(RATE_CLASSES, [6, 12, 18, 24]).map((i) => i.label))
      .toEqual(['5% – 10%', '10% – 15%', '15% – 20%', '20% – 25%']);
  });

  it('opens an end label when a value falls outside, so the legend never hides it', () => {
    expect(fixedClassItems(RATE_CLASSES, [3.2, 31]).map((i) => i.label))
      .toEqual(['Under 10%', '10% – 15%', '15% – 20%', '20% and above']);
  });
});

describe('NEET_CLASSES (youth NEET map)', () => {
  it('runs 15–20% green, 20–25% light yellow, 25–30% yellow, 30% and above red', () => {
    expect(NEET_CLASSES.map((c) => c.color)).toEqual(['#22c55e', '#fef08a', '#facc15', '#dc2626']);
    expect([17.5, 20, 24.9, 25, 29.9, 30, 35.5].map((v) => classIndex(NEET_CLASSES, v))).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect(fixedClassItems(NEET_CLASSES, [17.5, 32.9]).map((i) => i.label))
      .toEqual(['15% – 20%', '20% – 25%', '25% – 30%', '30% and above']);
  });
});
