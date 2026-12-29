export type Shot = "whole" | "gauges" | "keys" | "dial" | "head" | "back" | "dressed";

/** Where the camera stands for each part of the page: what it looks at, how much
    of it has to fit, and from which side. The loading silhouette stands there too. */
export const SHOTS: Record<
  Shot,
  {
    at: [number, number, number];
    w: number;
    h: number;
    yaw: number;
    pitch: number;
  }
> = {
  whole: { at: [0, 10.4, 0], w: 20, h: 22.5, yaw: -0.5, pitch: 0.2 },
  gauges: { at: [0, 11.6, 1.5], w: 12.6, h: 13, yaw: -0.24, pitch: 0.1 },
  keys: { at: [0, 9.9, 1], w: 14, h: 20.5, yaw: 0.36, pitch: 0.12 },
  dial: { at: [0, 9.9, 1], w: 13.4, h: 20.5, yaw: -0.14, pitch: 0.05 },
  head: { at: [0, 16.9, 0], w: 13.5, h: 12.5, yaw: -0.42, pitch: 0.14 },
  /** The whole meter again, with room on top for the tallest hat. */
  dressed: { at: [0, 11.2, 0], w: 20, h: 24, yaw: -0.5, pitch: 0.18 },
  back: { at: [0, 10.4, 0], w: 16.5, h: 22.5, yaw: -0.95, pitch: 0.26 },
};

/** The camera's vertical field of view, in degrees. */
export const FOV = 22;
