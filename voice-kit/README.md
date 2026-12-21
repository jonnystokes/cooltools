# voice-kit

Files the Voice Kit (Projects\voice-kit, built into Home Link, the Text editor and the Book reader) loads the first time
a reading has Chinese in it, kept at one address for every program so a phone keeps one copy:

- `zh-pinyin-<version>.json`: pypinyin's readings with the phrases misaki loads, for the Chinese voice (Kokoro-82M-v1.1-zh).
  Made by Projects\voice-kit\tools\zh-pinyin.py; the name carries the data's version, so a rebuilt file is a new address.
