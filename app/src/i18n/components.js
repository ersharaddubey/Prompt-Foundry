import React, { forwardRef } from 'react';
import { Text as RNText, TextInput as RNTextInput } from 'react-native';
import { tr, useLang } from './index';

const isPlain = (c) => typeof c === 'string' || typeof c === 'number';

export const Text = forwardRef(function Text({ children, ...props }, ref) {
  const lang = useLang();
  const list = React.Children.toArray(children);
  const content = list.length && list.every(isPlain)
    ? tr(list.join(''), lang)
    : React.Children.map(children, (c) => (typeof c === 'string' ? tr(c, lang) : c));
  return <RNText ref={ref} {...props}>{content}</RNText>;
});

export const TextInput = forwardRef(function TextInput({ placeholder, ...props }, ref) {
  const lang = useLang();
  return <RNTextInput ref={ref} placeholder={tr(placeholder, lang)} {...props} />;
});
