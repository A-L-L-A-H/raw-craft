import { fields, type AddonDefinition } from '@craft/kernel';

export const I18N_ADDON_MANIFEST: AddonDefinition = {
  id: 'craft.addon_i18n',
  name: 'Multi-Language Add-On (EN / ID)',
  version: '1.0.0',
  depends: ['craft.base'],
  layoutPreset: 'main-rail',
  models: [
    {
      name: 'craft.i18n_override',
      tableName: 'craft_i18n_overrides',
      label: 'Translation Override',
      pluralLabel: 'Translation Overrides',
      workspaceScoped: true,
      recName: 'translation_key',
      fields: {
        locale: fields.selection('Locale', [
          { value: 'en', label: 'English' },
          { value: 'id', label: 'Bahasa Indonesia' },
        ]),
        translation_key: fields.char('Translation Key', { required: true }),
        translated_value: fields.text('Translated Value', { required: true }),
      },
    },
  ],
};
