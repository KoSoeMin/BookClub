import { useTranslation } from 'react-i18next'

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const value = i18n.language.startsWith('my') ? 'my' : 'en'

  return (
    <label className="lang-switcher">
      <span className="sr-only">{t('layout.languageLabel')}</span>
      <select
        className="language-select"
        value={value}
        onChange={(e) => void i18n.changeLanguage(e.target.value)}
      >
        <option value="en">English</option>
        <option value="my">မြန်မာ</option>
      </select>
    </label>
  )
}
