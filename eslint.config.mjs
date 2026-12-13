import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.claude/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
