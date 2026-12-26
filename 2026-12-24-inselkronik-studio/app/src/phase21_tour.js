// phase21_tour.js — Inselkronik Studio Phase 21 (v21.0 / UI-v17):
// Reines Zustandsmodul fuer den 4-Schritt-Atlas-Rundgang.

export const TOUR_STEPS = Object.freeze([
  Object.freeze({
    id: "map",
    targetSelector: "#mapCanvas, .viewport-wrap",
    titleKey: "p21_tour_1_title",
    bodyKey: "p21_tour_1_body",
  }),
  Object.freeze({
    id: "time",
    targetSelector: ".time-bar, #clockBadge",
    titleKey: "p21_tour_2_title",
    bodyKey: "p21_tour_2_body",
  }),
  Object.freeze({
    id: "spotlight",
    targetSelector: "#p21ProvinceSpotlight, #mapCanvas",
    titleKey: "p21_tour_3_title",
    bodyKey: "p21_tour_3_body",
  }),
  Object.freeze({
    id: "depth",
    targetSelector: "#p21TierBar, #p20OverlayMenuBtn",
    titleKey: "p21_tour_4_title",
    bodyKey: "p21_tour_4_body",
  }),
]);

export function createTourState() {
  return { open: false, stepIndex: 0, completed: false };
}

export function startTour(state) {
  return { ...state, open: true, stepIndex: 0 };
}

export function nextTourStep(state) {
  if (!state.open) return state;
  if (state.stepIndex >= TOUR_STEPS.length - 1) {
    return { open: false, stepIndex: TOUR_STEPS.length - 1, completed: true };
  }
  return { ...state, stepIndex: state.stepIndex + 1 };
}

export function prevTourStep(state) {
  if (!state.open) return state;
  return { ...state, stepIndex: Math.max(0, state.stepIndex - 1) };
}

export function closeTour(state, markCompleted = false) {
  return { ...state, open: false, completed: Boolean(state.completed || markCompleted) };
}
