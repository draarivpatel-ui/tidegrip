export function installVisibilityPause({ onHide }) {
  const visibilityHandler = () => {
    if (document.visibilityState === 'hidden') onHide('visibility');
  };
  const blurHandler = () => onHide('blur');
  document.addEventListener('visibilitychange', visibilityHandler);
  window.addEventListener('blur', blurHandler);
  return {
    triggerHide: () => onHide('debug'),
    destroy() {
      document.removeEventListener('visibilitychange', visibilityHandler);
      window.removeEventListener('blur', blurHandler);
    },
  };
}
