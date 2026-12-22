import type { ColorSystemOptions, ThemeOptions } from '@mui/material/styles';
import type {} from '@mui/material/themeCssVarsAugmentation';

const LIST_ICON_WIDTH = 36;

/** The default "Dark" color scheme. */
export const DEFAULT_COLOR_SCHEME: ColorSystemOptions = {
    palette: {
        mode: 'dark',
        primary: {
            main: '#D97732',
            contrastText: '#FFFFFF'
        },
        secondary: {
            main: '#D97732'
        },
        background: {
            default: '#0B0C0E',
            paper: '#17181B'
        },
        text: {
            primary: '#E8E9EB',
            secondary: '#A4A8AE'
        },
        divider: 'rgba(255, 255, 255, 0.07)',
        action: {
            selectedOpacity: 0.14,
            hover: 'rgba(255, 255, 255, 0.06)',
            focus: 'rgba(217, 119, 50, 0.25)'
        },
        starIcon: {
            main: '#D97732'
        },
        error: {
            main: '#E5484D'
        },
        AppBar: {
            defaultBg: '#101114'
        }
    }
};

/** The default customizations to the default MUI theme. */
export const DEFAULT_THEME_OPTIONS: ThemeOptions = {
    shape: {
        borderRadius: 6
    },
    typography: {
        fontFamily: '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, Roboto, "Noto Sans", Helvetica, Arial, sans-serif',
        button: {
            textTransform: 'none',
            fontWeight: 600,
            fontSize: '0.875rem'
        },
        h1: {
            fontSize: '1.875rem',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            color: '#E8E9EB'
        },
        h2: {
            fontSize: '1.375rem',
            fontWeight: 600,
            letterSpacing: '-0.01em',
            color: '#E8E9EB'
        },
        h3: {
            fontSize: '1.125rem',
            fontWeight: 600,
            color: '#E8E9EB'
        },
        body1: {
            color: '#E8E9EB',
            fontSize: '0.95rem',
            lineHeight: 1.5
        },
        body2: {
            color: '#A4A8AE',
            fontSize: '0.875rem'
        }
    },
    components: {
        MuiAlert: {
            styleOverrides: {
                message: {
                    flexGrow: 1
                }
            }
        },
        MuiAppBar: {
            styleOverrides: {
                root: {
                    backgroundColor: 'rgba(11, 12, 14, 0.96)',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.07)'
                },
                colorTransparent: ({ theme }) => ({
                    color: theme.vars.palette.text.primary
                })
            }
        },
        MuiButton: {
            defaultProps: {
                variant: 'contained'
            },
            styleOverrides: {
                root: {
                    borderRadius: 6,
                    padding: '6px 18px',
                    minHeight: 38,
                    boxShadow: 'none',
                    transition: 'background-color 120ms ease, color 120ms ease, transform 120ms ease',
                    '&:hover': {
                        boxShadow: 'none'
                    },
                    '&:active': {
                        transform: 'scale(0.98)',
                        boxShadow: 'none'
                    },
                    '&.Mui-focusVisible': {
                        outline: '2px solid #D97732',
                        outlineOffset: 3,
                        boxShadow: 'none'
                    }
                },
                // White is the main action on every page; orange is kept for state (see components/khylo/ui/_tokens.scss)
                containedPrimary: {
                    backgroundColor: '#F3F3F5',
                    color: '#0B0C0E',
                    '&:hover': {
                        backgroundColor: '#FFFFFF'
                    }
                },
                outlinedPrimary: {
                    color: '#E8E9EB',
                    borderColor: 'rgba(255, 255, 255, 0.2)',
                    '&:hover': {
                        borderColor: 'rgba(255, 255, 255, 0.4)',
                        backgroundColor: 'rgba(255, 255, 255, 0.06)'
                    }
                },
                textPrimary: {
                    color: '#E8E9EB',
                    '&:hover': {
                        backgroundColor: 'rgba(255, 255, 255, 0.06)'
                    }
                }
            },
            variants: [
                {
                    props: {
                        size: 'large'
                    },
                    style: {
                        fontSize: '1rem',
                        fontWeight: 700,
                        minHeight: 46,
                        padding: '8px 24px'
                    }
                }
            ]
        },
        MuiFab: {
            styleOverrides: {
                primary: {
                    backgroundColor: '#F3F3F5',
                    color: '#0B0C0E',
                    '&:hover': {
                        backgroundColor: '#FFFFFF'
                    }
                }
            }
        },
        MuiPaper: {
            styleOverrides: {
                root: {
                    backgroundImage: 'none'
                },
                rounded: {
                    borderRadius: 8
                }
            }
        },
        MuiCard: {
            styleOverrides: {
                root: {
                    borderRadius: 10
                }
            }
        },
        MuiDialog: {
            styleOverrides: {
                paper: {
                    borderRadius: 12,
                    backgroundColor: '#1B1B1F',
                    border: '1px solid rgba(255, 255, 255, 0.1)'
                }
            }
        },
        MuiMenu: {
            styleOverrides: {
                paper: {
                    borderRadius: 8,
                    backgroundColor: '#252529',
                    border: '1px solid rgba(255, 255, 255, 0.1)'
                }
            }
        },
        MuiMenuItem: {
            styleOverrides: {
                root: {
                    borderRadius: 4,
                    margin: '0 6px',
                    fontSize: '0.875rem'
                }
            }
        },
        MuiTooltip: {
            styleOverrides: {
                tooltip: {
                    backgroundColor: '#2B2B2E',
                    color: '#E8E9EB',
                    fontSize: '0.75rem',
                    border: '1px solid rgba(255, 255, 255, 0.1)'
                }
            }
        },
        MuiFilledInput: {
            styleOverrides: {
                root: {
                    borderRadius: 6,
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    '&::before': {
                        display: 'none'
                    }
                }
            }
        },
        MuiFormControl: {
            defaultProps: {
                variant: 'filled'
            }
        },
        MuiFormHelperText: {
            styleOverrides: {
                root: {
                    fontSize: '1rem'
                }
            }
        },
        MuiTextField: {
            defaultProps: {
                variant: 'filled'
            }
        },
        MuiListItemIcon: {
            styleOverrides: {
                root: {
                    minWidth: LIST_ICON_WIDTH
                }
            }
        },
        MuiListSubheader: {
            styleOverrides: {
                root: {
                    // NOTE: Added for drawer subheaders, but maybe it won't work in other cases?
                    backgroundColor: 'inherit',
                    position: 'initial'
                }
            }
        },
        MuiListItemText: {
            styleOverrides: {
                inset: {
                    paddingLeft: LIST_ICON_WIDTH
                }
            }
        }
    }
};
