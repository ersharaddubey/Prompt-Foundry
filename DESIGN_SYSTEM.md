# Design system (admin web, appAdmin/client)
Source of truth: `tailwind.config.js` and `src/index.css`.

## Colors
- Page `bg-dark-900`, card `bg-dark-800`, input `bg-dark-700`, borders `dark-600` / `dark-500`.
- Primary action: `from-violet-600 to-fuchsia-600` gradient. Focus: `border-violet-500`.
- Text: white, secondary `text-gray-400`. Errors: `red-400` on `red-500/10`.

## Shape and type
- Cards `rounded-2xl p-6`; inputs and buttons `rounded-xl`; system font stack; body controls `text-sm`.

## Rules
- Reuse these tokens before adding new colors or libraries.
- Every screen needs loading, empty and error states, visible keyboard focus and a mobile layout.
