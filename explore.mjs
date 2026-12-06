const progress = document.querySelector('.world-progress');
if (progress) {
  function updateProgress() {
    const available = document.documentElement.scrollHeight - innerHeight;
    progress.value = available > 0 ? Math.min(100, Math.max(0, scrollY / available * 100)) : 0;
  }
  addEventListener('scroll', updateProgress, { passive: true });
  addEventListener('resize', updateProgress);
  updateProgress();
}

const characterDetail = document.querySelector('#character-detail');
if (characterDetail) {
  const bios = {
    john: '加利利漁夫西庇太的兒子，雅各的弟弟。在漁船上醒來後，他開始注意到，有些熟悉的動作背後，藏著自己也說不清的記憶。',
    james: '約翰的哥哥。漁網破了口，雅各一邊催弟弟趕緊補網，一邊把包著半塊麥餅的粗布塞到他膝邊。',
    andrew: '和約翰同樣來自伯賽大。兩人跟隨施洗約翰，並在約旦河畔一起聽見他指認耶穌。'
  };
  document.querySelectorAll('[data-character]').forEach(portrait => {
    portrait.addEventListener('click', () => {
      document.querySelector('#character-name').textContent = portrait.querySelector('.portrait-name').textContent;
      document.querySelector('#character-bio').textContent = bios[portrait.dataset.character];
      characterDetail.showModal();
    });
  });
}
