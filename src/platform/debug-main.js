import { bootGame } from '../boot.js';
import { installHarnessStatus, installDebugHooks } from './debug.js';

const params = new URLSearchParams(window.location.search);
const controller = await bootGame({
  bot: params.get('bot'),
  zone: params.get('zone'),
});

installHarnessStatus(() => ({
  ready: controller.ready(),
  frames: controller.frames(),
  state: controller.state().mode,
  zone: controller.state().zone,
  heightM: controller.state().heightM,
}));

installDebugHooks(params.get('debug') === '1', {
  seed: controller.seed,
  state: controller.state,
  events: controller.events,
  startAt: controller.startAt,
  bot: controller.bot,
  pauseInfo: controller.pauseInfo,
  forceHide: controller.forceHide,
  audioState: controller.audioState,
  forceGameOver: controller.forceGameOver,
});
