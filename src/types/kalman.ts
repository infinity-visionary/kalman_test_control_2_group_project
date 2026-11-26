export type ScenarioId = 'cv_2d' | 'turn_2d' | 'ballistic_1d';

export type MatlabStyle = 'pure_matrix' | 'control_toolbox' | 'sensor_fusion';

export interface SimulationParams {
  scenario: ScenarioId;
  dt: number; // Sampling interval (s)
  numSteps: number; // Total discrete steps N
  processNoiseQ: number; // Process noise spectral density q
  measurementNoiseR: number; // Measurement noise std dev sigma_r (m)
  seed: number; // Deterministic PRNG seed
}

export interface CovarianceEllipse {
  cx: number;
  cy: number;
  rx: number; // Major axis radius (95% Chi-square scaled)
  ry: number; // Minor axis radius (95% Chi-square scaled)
  angleDeg: number; // Orientation in degrees
}

export interface KalmanStep {
  k: number;
  t: number;
  // Ground truth state
  trueX: number;
  trueY: number;
  trueVx: number;
  trueVy: number;
  // Noisy sensor measurement z_k
  measX: number;
  measY: number;
  // Prior prediction x_{k|k-1}
  predX: number;
  predY: number;
  // Posterior estimate x_{k|k}
  estX: number;
  estY: number;
  estVx: number;
  estVy: number;
  // Errors
  posError: number;
  measError: number;
  velError: number;
  // Standard deviations from posterior covariance P_{k|k}
  sigmaX: number;
  sigmaY: number;
  sigmaVx: number;
  // Kalman gain & innovation
  gainPos: number; // K[0,0]
  gainVel: number; // K[1,0]
  innovationNorm: number; // ||z_k - H x_{k|k-1}||
  // 2D 95% confidence ellipse for position
  ellipse: CovarianceEllipse;
  // Full numerical matrices for live inspection
  matrices: {
    xHat: number[];
    P: number[][];
    K: number[][];
    P_pred: number[][];
  };
}

export interface SimulationResult {
  params: SimulationParams;
  steps: KalmanStep[];
  F: number[][];
  H: number[][];
  Q: number[][];
  R: number[][];
  stateLabels: string[];
  measurementLabels: string[];
  metrics: {
    kalmanPosRmse: number;
    rawMeasRmse: number;
    noiseReductionPct: number;
    velRmse: number;
    finalTraceP: number;
    avgKalmanGainPos: number;
  };
}

export interface LayerVisibility {
  truePath: boolean;
  measurements: boolean;
  estimate: boolean;
  prediction: boolean;
  covarianceEllipse: boolean;
}
