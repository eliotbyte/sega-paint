// What the magazine itself says, in its languages.
export const WORDS = {
  en: { issue: 'In this issue', more: 'And also', close: 'To the main menu', prev: 'Previous song', next: 'Next song', play: 'Play / pause', home: 'Contents', shelf: 'All issues', set: 'Settings', vol: 'Volume',
    load: 'PRINTING...', tunes: (n) => `${n} ${n === 1 ? 'tune' : 'tunes'} here`, tune: (n) => `Tune ${n}`, soon: 'soon', no: (n) => `No. ${n}`,
    shelfHead: 'The shelf',
    poster: 'Poster', price: 'Price: one evening' },
  ru: { issue: 'В этом номере', more: 'А ещё', close: 'В главное меню', prev: 'Предыдущая песня', next: 'Следующая песня', play: 'Играть / пауза', home: 'Содержание', shelf: 'Все номера', set: 'Настройки', vol: 'Громкость',
    load: 'ПЕЧАТАЕТСЯ...', tunes: (n) => `Мелодий здесь: ${n}`, tune: (n) => `Мелодия ${n}`, soon: 'скоро', no: (n) => `№ ${n}`,
    shelfHead: 'Полка',
    poster: 'Плакат', price: 'Цена: один вечер' },
};
