// Play once on entry. Without motion or scripting the completed assignment is the poster.
const example = document.getElementById('demo');
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  example.classList.add('rehearse');
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    example.classList.add('in-frame');
    observer.disconnect();
  }, {threshold:0.35});
  observer.observe(example);
}
