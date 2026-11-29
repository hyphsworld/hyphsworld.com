/* Open the requested lesson when a creator follows a tutorial shortcut. */
(function () {
  'use strict';
  function openLesson() {
    var lesson = document.getElementById(location.hash.slice(1));
    if (lesson && lesson.matches('details.lesson')) lesson.open = true;
  }
  window.addEventListener('hashchange', openLesson);
  openLesson();
})();
