import { MatlabStyle, SimulationResult } from '../types/kalman';

function fmt(n: number, decimals = 4): string {
  return Number.isInteger(n) ? n.toString() : n.toFixed(decimals);
}

export function generateMatlabFilename(result: SimulationResult, style: MatlabStyle): string {
  const { scenario } = result.params;
  const suffix =
    style === 'pure_matrix' ? 'matrix' : style === 'control_toolbox' ? 'statespace' : 'trackingKF';
  return `kalman_${scenario}_${suffix}.m`;
}

export function generateMatlabScript(result: SimulationResult, style: MatlabStyle): string {
  const { params } = result;
  const { scenario, dt, numSteps, processNoiseQ: q, measurementNoiseR: sigmaR, seed } = params;

  if (scenario === 'ballistic_1d') {
    if (style === 'pure_matrix') {
      return `%% 1D Ballistic Altitude & Velocity Estimation using Discrete Kalman Filter
% Generated for MATLAB (No extra toolboxes required)
clear; clc; close all;
rng(${seed}); % Reproducible noise seed

%% 1. Simulation Parameters
dt = ${fmt(dt, 3)};               % Sampling interval (s)
N  = ${numSteps};                 % Total discrete time steps
t  = (0:N-1) * dt;        % Time vector (s)
g  = 9.81;                % Gravitational acceleration (m/s^2)
q  = ${fmt(q, 3)};               % Process noise intensity
sigma_r = ${fmt(sigmaR, 3)};        % Altimeter measurement noise std dev (m)

%% 2. State-Space Model Matrices: x = [altitude; vz]
F = [1, dt;
     0, 1];               % State transition matrix
B = [0.5*dt^2; dt];       % Control input matrix
u = -g;                   % Known downward acceleration
H = [1, 0];               % Measurement matrix (altitude only)

Q = q * [0.25*dt^4, 0.5*dt^3;
         0.5*dt^3,  dt^2]; % Process noise covariance
R = sigma_r^2;            % Measurement noise covariance

%% 3. Generate Ground Truth & Noisy Altimeter Measurements
x_true = zeros(2, N);
x_true(:, 1) = [120; 15]; % Initial height 120 m, upward velocity 15 m/s
z = zeros(1, N);
z(1) = H * x_true(:, 1) + sigma_r * randn;

for k = 2:N
    w_accel = sqrt(q) * 0.35 * randn;
    h_next = x_true(1, k-1) + x_true(2, k-1)*dt + 0.5*(u + w_accel)*dt^2;
    v_next = x_true(2, k-1) + (u + w_accel)*dt;
    if h_next <= 0
        x_true(:, k) = [0; -0.65 * v_next];
    else
        x_true(:, k) = [h_next; v_next];
    end
    z(k) = H * x_true(:, k) + sigma_r * randn;
end

%% 4. Kalman Filter Initialization & Recursive Loop
x_hat = [115; 10];        % Initial state estimate
P = diag([25, 10]);       % Initial error covariance

x_est_hist = zeros(2, N);
sigma_h    = zeros(1, N);
K_hist     = zeros(2, N);

for k = 1:N
    % --- Predict Step (Time Update) ---
    x_pred = F * x_hat + B * u;
    P_pred = F * P * F' + Q;

    % --- Update Step (Measurement Correction) ---
    y_innov = z(k) - H * x_pred;                 % Innovation residual
    S = H * P_pred * H' + R;                     % Innovation covariance
    K = (P_pred * H') / S;                       % Optimal Kalman gain
    x_hat = x_pred + K * y_innov;                % Posterior state estimate
    I_KH = eye(2) - K * H;
    P = I_KH * P_pred * I_KH' + K * R * K';      % Joseph-form covariance update

    % Store telemetry
    x_est_hist(:, k) = x_hat;
    sigma_h(k) = sqrt(P(1, 1));
    K_hist(:, k) = K;
end

%% 5. Quantitative Performance Metrics
rmse_kalman = sqrt(mean((x_est_hist(1, :) - x_true(1, :)).^2));
rmse_meas   = sqrt(mean((z - x_true(1, :)).^2));
rmse_vel    = sqrt(mean((x_est_hist(2, :) - x_true(2, :)).^2));
fprintf('Raw Altimeter RMSE : %.4f m\\n', rmse_meas);
fprintf('Kalman Altitude RMSE: %.4f m (%.1f%% reduction)\\n', ...
    rmse_kalman, 100*(rmse_meas - rmse_kalman)/rmse_meas);
fprintf('Kalman Velocity RMSE: %.4f m/s\\n', rmse_vel);

%% 6. Visualization
figure('Color', 'w', 'Name', '1D Ballistic Kalman Filter');
subplot(2, 1, 1);
plot(t, x_true(1, :), 'g-', 'LineWidth', 1.8); hold on;
plot(t, z, 'o', 'Color', [0.85 0.47 0.02], 'MarkerSize', 4);
plot(t, x_est_hist(1, :), 'b-', 'LineWidth', 1.8);
fill([t, fliplr(t)], [x_est_hist(1,:)+2*sigma_h, fliplr(x_est_hist(1,:)-2*sigma_h)], ...
    'b', 'FaceAlpha', 0.12, 'EdgeColor', 'none');
grid on; xlabel('Time (s)'); ylabel('Altitude (m)');
title('1D Ballistic Altitude Estimation with 95% Confidence Band');
legend('True Altitude', 'Noisy Measurement', 'Kalman Estimate', '2\\sigma Bound');

subplot(2, 1, 2);
plot(t, x_est_hist(1, :) - x_true(1, :), 'b-', 'LineWidth', 1.4); hold on;
plot(t, 2*sigma_h, 'r--'); plot(t, -2*sigma_h, 'r--');
grid on; xlabel('Time (s)'); ylabel('Error (m)');
title('Estimation Error vs Theoretical \\pm2\\sigma Bounds');`;
    }

    if (style === 'control_toolbox') {
      return `%% 1D Ballistic Estimation using MATLAB Control System Toolbox (kalman)
% Requires: Control System Toolbox
clear; clc; close all;
rng(${seed});

dt = ${fmt(dt, 3)};
N  = ${numSteps};
t  = (0:N-1)' * dt;
g  = 9.81;
q  = ${fmt(q, 3)};
sigma_r = ${fmt(sigmaR, 3)};

%% Discrete Plant Model with Known Gravity Input + Process Noise
F = [1, dt; 0, 1];
B = [0.5*dt^2; dt];
G = [0.5*dt^2; dt]; % Process noise input channel
H = [1, 0];

sys = ss(F, [B, G], H, 0, dt);
Q = q;
R = sigma_r^2;

% Design steady-state Kalman estimator
[kalmf, L, P] = kalman(sys, Q, R);

%% Simulate Plant & Measurement Noise
u_grav = -g * ones(N, 1);
w_proc = sqrt(q) * 0.35 * randn(N, 1);
v_meas = sigma_r * randn(N, 1);

x0 = [120; 15];
[y_true, ~, x_true] = lsim(sys, [u_grav, w_proc], t, x0);
z = y_true + v_meas;

% Run Kalman filter response
[y_est, ~, x_est] = lsim(kalmf, [u_grav, z], t, [115; 10]);

fprintf('Raw Measurement RMSE : %.4f m\\n', sqrt(mean((z - y_true).^2)));
fprintf('Kalman Filter RMSE   : %.4f m\\n', sqrt(mean((y_est - y_true).^2)));

figure('Color', 'w');
plot(t, y_true, 'g-', 'LineWidth', 1.8); hold on;
plot(t, z, '.', 'Color', [0.85 0.47 0.02], 'MarkerSize', 10);
plot(t, y_est, 'b-', 'LineWidth', 1.8);
grid on; xlabel('Time (s)'); ylabel('Altitude (m)');
title('Control System Toolbox kalman() Estimation');
legend('True Altitude', 'Noisy Measurement', 'Kalman Output');`;
    }

    return `%% 1D Ballistic Estimation using Sensor Fusion Toolbox (trackingKF)
% Requires: Sensor Fusion and Tracking Toolbox
clear; clc; close all;
rng(${seed});

dt = ${fmt(dt, 3)};
N  = ${numSteps};
t  = (0:N-1) * dt;
g  = 9.81;
q  = ${fmt(q, 3)};
sigma_r = ${fmt(sigmaR, 3)};

%% Configure 1D Constant-Acceleration / Ballistic Filter
kf = trackingKF('MotionModel', '1D Constant Acceleration', ...
    'State', [115; 10; -g], ...
    'StateCovariance', diag([25, 10, 0.01]), ...
    'ProcessNoise', q, ...
    'MeasurementNoise', sigma_r^2);

x_true = [120; 15];
est_pos = zeros(1, N);
z_hist  = zeros(1, N);
true_h  = zeros(1, N);

for k = 1:N
    if k > 1
        h_n = x_true(1) + x_true(2)*dt - 0.5*g*dt^2;
        v_n = x_true(2) - g*dt;
        if h_n <= 0, x_true = [0; -0.65*v_n]; else, x_true = [h_n; v_n]; end
    end
    true_h(k) = x_true(1);
    z_hist(k) = x_true(1) + sigma_r * randn;

    predict(kf, dt);
    x_corr = correct(kf, z_hist(k));
    est_pos(k) = x_corr(1);
end

fprintf('Raw RMSE: %.4f m | trackingKF RMSE: %.4f m\\n', ...
    sqrt(mean((z_hist - true_h).^2)), sqrt(mean((est_pos - true_h).^2)));

figure('Color', 'w');
plot(t, true_h, 'g-', t, z_hist, 'o', t, est_pos, 'b-', 'LineWidth', 1.5);
grid on; xlabel('Time (s)'); ylabel('Altitude (m)');
legend('True', 'Measurement', 'trackingKF Estimate');`;
  }

  // 2D Constant Velocity or 2D Curved Maneuver
  const isTurn = scenario === 'turn_2d';
  const initTrueStr = isTurn ? '[0; 14; 0; 2]' : '[0; 11; 5; 6]';

  if (style === 'pure_matrix') {
    return `%% ${isTurn ? '2D Maneuvering Target' : '2D Constant Velocity'} Tracking using Discrete Kalman Filter
% Pure MATLAB Matrix Implementation (No toolboxes required)
clear; clc; close all;
rng(${seed}); % Seed matches web simulator

%% 1. Simulation & Tuning Parameters
dt = ${fmt(dt, 3)};               % Sampling period (s)
N  = ${numSteps};                 % Number of radar/sensor scans
t  = (0:N-1) * dt;        % Time vector (s)
q  = ${fmt(q, 3)};               % Process noise intensity (tune Q)
sigma_r = ${fmt(sigmaR, 3)};        % Measurement noise std dev (m)

%% 2. 2D Constant Velocity State-Space Matrices: x = [px; vx; py; vy]
F = [1, dt, 0,  0;
     0,  1, 0,  0;
     0,  0, 1, dt;
     0,  0, 0,  1];       % State transition matrix

H = [1, 0, 0, 0;
     0, 0, 1, 0];         % Position-only measurement matrix

Q_block = [0.25*dt^4, 0.5*dt^3;
           0.5*dt^3,  dt^2];
Q = q * blkdiag(Q_block, Q_block); % Process noise covariance
R = (sigma_r^2) * eye(2);          % Measurement noise covariance

%% 3. Generate Target Trajectory & Noisy Sensor Measurements
x_true = zeros(4, N);
x_true(:, 1) = ${initTrueStr};
z = zeros(2, N);
z(:, 1) = H * x_true(:, 1) + sigma_r * randn(2, 1);

for k = 2:N
    ${
      isTurn
        ? `% Coordinated S-turn target dynamics
    if t(k-1) < (N*dt)/2, omega = 0.35; else, omega = -0.35; end
    speed = hypot(x_true(2, k-1), x_true(4, k-1));
    heading = atan2(x_true(4, k-1), x_true(2, k-1)) + omega*dt + 0.015*randn;
    vx_n = speed * cos(heading);
    vy_n = speed * sin(heading);
    x_true(:, k) = [x_true(1, k-1) + 0.5*(x_true(2, k-1)+vx_n)*dt; vx_n; ...
                    x_true(3, k-1) + 0.5*(x_true(4, k-1)+vy_n)*dt; vy_n];`
        : `% Constant velocity with small random acceleration disturbances
    ax = sqrt(q) * 0.45 * randn;
    ay = sqrt(q) * 0.45 * randn;
    x_true(:, k) = [x_true(1, k-1) + x_true(2, k-1)*dt + 0.5*ax*dt^2; ...
                    x_true(2, k-1) + ax*dt; ...
                    x_true(3, k-1) + x_true(4, k-1)*dt + 0.5*ay*dt^2; ...
                    x_true(4, k-1) + ay*dt];`
    }
    z(:, k) = H * x_true(:, k) + sigma_r * randn(2, 1);
end

%% 4. Kalman Filter Initialization & Recursive Estimation
x_hat = [x_true(1,1)-2.5; x_true(2,1)*0.7; x_true(3,1)+2.5; x_true(4,1)*0.7];
P = diag([20, 10, 20, 10]);

x_est_hist = zeros(4, N);
K_gain_pos = zeros(1, N);
sigma_x    = zeros(1, N);

for k = 1:N
    % --- Step A: Time Update (Predict) ---
    x_pred = F * x_hat;
    P_pred = F * P * F' + Q;

    % --- Step B: Measurement Update (Correct) ---
    innov = z(:, k) - H * x_pred;               % Innovation vector
    S = H * P_pred * H' + R;                    % Innovation covariance
    K = (P_pred * H') / S;                      % Optimal Kalman gain
    x_hat = x_pred + K * innov;                 % Updated state estimate
    I_KH = eye(4) - K * H;
    P = I_KH * P_pred * I_KH' + K * R * K';     % Stabilized covariance update

    x_est_hist(:, k) = x_hat;
    K_gain_pos(k) = K(1, 1);
    sigma_x(k) = sqrt(P(1, 1));
end

%% 5. Quantitative Error Analysis
err_kalman = hypot(x_est_hist(1,:) - x_true(1,:), x_est_hist(3,:) - x_true(3,:));
err_meas   = hypot(z(1,:) - x_true(1,:), z(2,:) - x_true(3,:));
rmse_kalman = sqrt(mean(err_kalman.^2));
rmse_meas   = sqrt(mean(err_meas.^2));

fprintf('Raw Sensor RMSE     : %.4f m\\n', rmse_meas);
fprintf('Kalman Position RMSE: %.4f m (%.1f%% noise reduction)\\n', ...
    rmse_kalman, 100*(rmse_meas - rmse_kalman)/rmse_meas);
fprintf('Final Trace(P)      : %.4f\\n', trace(P));

%% 6. Plots for Project Report
figure('Color', 'w', 'Name', 'Kalman Filter 2D Tracking');
subplot(2, 2, [1 3]);
plot(x_true(1,:), x_true(3,:), 'g-', 'LineWidth', 1.8); hold on;
plot(z(1,:), z(2,:), 'o', 'Color', [0.85 0.47 0.02], 'MarkerSize', 4);
plot(x_est_hist(1,:), x_est_hist(3,:), 'b-', 'LineWidth', 1.8);
axis equal; grid on;
xlabel('Position X (m)'); ylabel('Position Y (m)');
title('2D Trajectory Tracking & State Estimation');
legend('Ground Truth', 'Noisy Measurements', 'Kalman Estimate', 'Location', 'best');

subplot(2, 2, 2);
plot(t, err_meas, ':', 'Color', [0.85 0.47 0.02]); hold on;
plot(t, err_kalman, 'b-', 'LineWidth', 1.4);
grid on; xlabel('Time (s)'); ylabel('Position Error (m)');
title('Instantaneous Tracking Error');
legend('Raw Sensor Error', 'Kalman Estimate Error');

subplot(2, 2, 4);
plot(t, K_gain_pos, 'k-', 'LineWidth', 1.5);
grid on; xlabel('Time (s)'); ylabel('Kalman Gain K(1,1)');
title('Kalman Gain Convergence');`;
  }

  if (style === 'control_toolbox') {
    return `%% 2D Target Tracking using MATLAB Control System Toolbox (kalman)
% Requires: Control System Toolbox
clear; clc; close all;
rng(${seed});

dt = ${fmt(dt, 3)};
N  = ${numSteps};
t  = (0:N-1)' * dt;
q  = ${fmt(q, 3)};
sigma_r = ${fmt(sigmaR, 3)};

%% State-Space Model: x = [px; vx; py; vy]
F = [1, dt, 0, 0;
     0,  1, 0, 0;
     0,  0, 1, dt;
     0,  0, 0, 1];
G = [0.5*dt^2, 0;
     dt,       0;
     0,        0.5*dt^2;
     0,        dt]; % Acceleration disturbance channels
H = [1, 0, 0, 0;
     0, 0, 1, 0];

sys = ss(F, G, H, 0, dt);
Q = q * eye(2);
R = (sigma_r^2) * eye(2);

% Synthesize discrete steady-state Kalman estimator
[kalmf, L, P_steady] = kalman(sys, Q, R);

%% Simulate Target & Run kalman() Filter
x0 = ${initTrueStr};
w = sqrt(q) * 0.45 * randn(N, 2);
[y_true, ~] = lsim(sys, w, t, x0);
z = y_true + sigma_r * randn(N, 2);

[y_est, ~] = lsim(kalmf, z, t);

rmse_meas = sqrt(mean(sum((z - y_true).^2, 2)));
rmse_kf   = sqrt(mean(sum((y_est - y_true).^2, 2)));
fprintf('Raw Sensor RMSE: %.4f m | Control Toolbox Kalman RMSE: %.4f m\\n', ...
    rmse_meas, rmse_kf);

figure('Color', 'w');
plot(y_true(:,1), y_true(:,2), 'g-', 'LineWidth', 1.8); hold on;
plot(z(:,1), z(:,2), 'o', 'Color', [0.85 0.47 0.02], 'MarkerSize', 4);
plot(y_est(:,1), y_est(:,2), 'b-', 'LineWidth', 1.8);
axis equal; grid on; xlabel('X (m)'); ylabel('Y (m)');
legend('True Path', 'Noisy Measurements', 'kalman() Estimate');`;
  }

  // Sensor Fusion Toolbox (trackingKF)
  return `%% 2D Target Tracking using MATLAB Sensor Fusion Toolbox (trackingKF)
% Requires: Sensor Fusion and Tracking Toolbox
clear; clc; close all;
rng(${seed});

dt = ${fmt(dt, 3)};
N  = ${numSteps};
t  = (0:N-1) * dt;
q  = ${fmt(q, 3)};
sigma_r = ${fmt(sigmaR, 3)};

%% Initialize MATLAB built-in trackingKF Object
x_init = ${initTrueStr};
kf = trackingKF('MotionModel', '2D Constant Velocity', ...
    'State', [x_init(1)-2.5; x_init(2)*0.7; x_init(3)+2.5; x_init(4)*0.7], ...
    'StateCovariance', diag([20, 10, 20, 10]), ...
    'ProcessNoise', q * eye(2), ...
    'MeasurementNoise', (sigma_r^2) * eye(2));

x_true = zeros(4, N);
x_true(:, 1) = x_init;
z_meas = zeros(2, N);
x_est  = zeros(4, N);

for k = 1:N
    if k > 1
        ${
          isTurn
            ? `if t(k-1) < (N*dt)/2, omega = 0.35; else, omega = -0.35; end
        spd = hypot(x_true(2, k-1), x_true(4, k-1));
        hdg = atan2(x_true(4, k-1), x_true(2, k-1)) + omega*dt + 0.015*randn;
        x_true(:, k) = [x_true(1, k-1)+spd*cos(hdg)*dt; spd*cos(hdg); ...
                        x_true(3, k-1)+spd*sin(hdg)*dt; spd*sin(hdg)];`
            : `ax = sqrt(q)*0.45*randn; ay = sqrt(q)*0.45*randn;
        x_true(:, k) = [x_true(1, k-1)+x_true(2, k-1)*dt+0.5*ax*dt^2; x_true(2, k-1)+ax*dt; ...
                        x_true(3, k-1)+x_true(4, k-1)*dt+0.5*ay*dt^2; x_true(4, k-1)+ay*dt];`
        }
    end
    z_meas(:, k) = [x_true(1, k); x_true(3, k)] + sigma_r * randn(2, 1);

    % Built-in Predict & Correct cycle
    predict(kf, dt);
    x_corr = correct(kf, z_meas(:, k));
    x_est(:, k) = x_corr;
end

rmse_kf = sqrt(mean((x_est(1,:) - x_true(1,:)).^2 + (x_est(3,:) - x_true(3,:)).^2));
fprintf('trackingKF 2D Position RMSE: %.4f m\\n', rmse_kf);

figure('Color', 'w');
plot(x_true(1,:), x_true(3,:), 'g-', 'LineWidth', 1.8); hold on;
plot(z_meas(1,:), z_meas(2,:), 'o', 'Color', [0.85 0.47 0.02], 'MarkerSize', 4);
plot(x_est(1,:), x_est(3,:), 'b-', 'LineWidth', 1.8);
axis equal; grid on; xlabel('X (m)'); ylabel('Y (m)');
title('trackingKF 2D Constant Velocity Tracking');
legend('Ground Truth', 'Sensor Measurements', 'trackingKF Estimate');`;
}

export function generateCsvDataset(result: SimulationResult): string {
  const header = 'step,time_s,true_x,true_y,meas_x,meas_y,est_x,est_y,est_vx,est_vy,pos_error_m,kalman_gain_pos';
  const rows = result.steps.map((s) =>
    [
      s.k,
      s.t.toFixed(3),
      s.trueX.toFixed(4),
      s.trueY.toFixed(4),
      s.measX.toFixed(4),
      s.measY.toFixed(4),
      s.estX.toFixed(4),
      s.estY.toFixed(4),
      s.estVx.toFixed(4),
      s.estVy.toFixed(4),
      s.posError.toFixed(4),
      s.gainPos.toFixed(4),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}
