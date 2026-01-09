tailwind.config = {
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'sans-serif'],
                mono: ['JetBrains Mono', 'monospace'],
            },
            colors: {
                gray: { 
                    50: '#f9fafb', 
                    100: '#f3f4f6', 
                    200: '#e5e7eb', 
                    300: '#d1d5db', 
                    400: '#9ca3af', 
                    500: '#6b7280', 
                    600: '#4b5563', 
                    800: '#1f2937', 
                    900: '#111827'
                }
            },
            fontSize: {
                'xxs': '0.65rem',
                'xs': '0.75rem',
                'sm': '0.8125rem',
                'base': '1rem',
                'xl': '1.25rem',
                '2xl': '1.5rem',
            }
        }
    }
};
