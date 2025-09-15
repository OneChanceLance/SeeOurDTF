// Signup.js
import axios from 'axios';
import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../firebase';
import { Container, Typography, TextField, Button, Paper, Box, ratingClasses } from '@mui/material';
import logo from '../components/images/sodtf logo dark stacked.png';
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";

function Signup() {
  const [error, setError] = useState('');
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const [form, setForm] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    phone: '',
  });
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const returnUrl = new URLSearchParams(location.search).get('returnUrl');

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await axios.post('https://createaccount-7tdimhpb4a-uc.a.run.app', {
        email: form.email,
        password: form.password,
        firstName: form.firstName,
        lastName: form.lastName,
        phone: form.phone,

      });

      if (response.data.success) {
        // Automatically log the user in after account creation
        const userCredential = await signInWithEmailAndPassword(auth, form.email, form.password);
        const token = await userCredential.user.getIdToken();
        localStorage.setItem('token', token);
        setLoading(false);
        const destination = returnUrl || '/';
        if (destination.startsWith('http')) {
          window.location.href = destination;
          return;
        }
        navigate(destination);
      } else {
        console.error('Account creation failed:', response.data.message);
        setLoading(false);
        const destination = returnUrl || '/';
        if (destination.startsWith('http')) {
          window.location.href = destination;
          return;
        }
        navigate(destination);
      }
    } catch (err) {
      console.error('Error submitting signup form:', err.message);
      setLoading(false);
    }
  };

  return (
    <Container
      maxWidth="lg"
      disableGutters
      sx={{
        display: 'flex',
        position: 'relative',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%)',
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
        margin: 0,
        padding: 5,
        width: '100vw',
        boxSizing: 'border-box',

      }}
    >
      {isMobile ? (
        <div id="container" style={{ borderRadius: 20, backgroundColor: '#ffffffff', overflow: 'hidden', display: 'flex', flexDirection: 'column', height: '70vh', width: '80vw', alignItems: 'center', justifyContent: 'center', zIndex: 5, boxShadow: '0 4px 8px rgba(179, 179, 179, 0.5)' }}>
          {/* Left side with logo */}
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'transparent', boxShadow: '0 4px 8px rgba(0, 0, 0, 0.1)', height: '100%', width: "100%" }}>
            <img src={logo} alt="See Our Designs" style={{ maxWidth: '60%', maxHeight: '60%' }} />
          </div>
          <div
            style={{
              flex: 1,
              backgroundColor: '#eaf3d4',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              height: '100%',
              width: '100%',
              zIndex: 0,
              fontFamily: 'Anek Latin'
            }}
          >
            <Typography
              variant="h4"
              gutterBottom
              align="center"
              sx={{
                fontFamily: 'Anek Latin',
                mb: 0,
                mt: 2,
                fontWeight: 'bold',
                color: '#5A6872',
                textAlign: 'center',
                width: '100%',

              }}
            >
              CREATE AN ACCOUNT
            </Typography>
            {error && <Typography color="error" align="center" sx={{ width: '100%', textAlign: 'center' }}>{error}</Typography>}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '80%', zIndex: -1 }}>
              <TextField
                name="firstName"
                label="First Name"
                variant="outlined"
                required
                sx={{
                  backgroundColor: 'white',
                  borderRadius: 0,
                  '& .MuiOutlinedInput-root': {
                    '& fieldset': {
                      border: 'none',
                    },
                    '&:hover fieldset': {
                      border: 'none',
                    },
                    '&.Mui-focused fieldset': {
                      border: 'none',
                    },
                  },
                }}
                fullWidth
                onChange={handleChange}
              />
              <TextField
                name="lastName"
                label="Last Name"
                required
                variant="outlined"
                sx={{
                  backgroundColor: 'white',
                  borderRadius: 0,
                  '& .MuiOutlinedInput-root': {
                    '& fieldset': {
                      border: 'none',
                    },
                    '&:hover fieldset': {
                      border: 'none',
                    },
                    '&.Mui-focused fieldset': {
                      border: 'none',
                    },
                  },
                }}
                fullWidth

                onChange={handleChange}
              />
              <TextField
                name="phone"
                label="Phone Number"
                variant="outlined"
                fullWidth
                sx={{
                  backgroundColor: 'white',
                  borderRadius: 0,
                  '& .MuiOutlinedInput-root': {
                    '& fieldset': {
                      border: 'none',
                    },
                    '&:hover fieldset': {
                      border: 'none',
                    },
                    '&.Mui-focused fieldset': {
                      border: 'none',
                    },
                  },
                }}

                required
                onChange={handleChange}
              />
              <TextField
                type="email"
                name="email"
                label="Email"
                variant="outlined"
                required
                fullWidth

                sx={{
                  backgroundColor: 'white',
                  borderRadius: 0,
                  '& .MuiOutlinedInput-root': {
                    '& fieldset': {
                      border: 'none',
                    },
                    '&:hover fieldset': {
                      border: 'none',
                    },
                    '&.Mui-focused fieldset': {
                      border: 'none',
                    },
                  },
                }}

                onChange={handleChange}
              />
              <TextField
                type="password"
                name="password"
                label="Password"
                variant="outlined"
                fullWidth

                color='#B0B0B0'
                required
                sx={{
                  backgroundColor: 'white',
                  borderRadius: 0,
                  '& .MuiOutlinedInput-root': {
                    '& fieldset': {
                      border: 'none',
                    },
                    '&:hover fieldset': {
                      border: 'none',
                    },
                    '&.Mui-focused fieldset': {
                      border: 'none',
                    },
                  },
                }}

                onChange={handleChange}
              />
              <Button
                type="submit"
                variant="outlined"
                disabled={loading}
                sx={{
                  borderColor: 'rgb(167, 198, 103)',
                  borderWidth: '2.5px',
                  color: 'rgb(167, 198, 103)',
                  borderRadius: '15px',
                  textTransform: 'none',
                  marginTop: 2,
                  width: '13rem',
                  alignSelf: 'center',
                  fontWeight: '500',
                  fontSize: '1.1rem',
                  py: 0.75,
                  '&:hover': {
                    borderColor: 'rgb(157, 201, 70))',
                    color: 'rgb(157, 201, 70)',
                    backgroundColor: 'rgba(157, 201, 70, 0.57))',
                  },
                }}
              >
                {loading ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <span>Creating</span>
                    <Box
                      component="span"
                      sx={{
                        width: 16,
                        height: 16,
                        border: '2px solid rgb(167, 198, 103)',
                        borderTop: '2px solid transparent',
                        borderRadius: '50%',
                        animation: 'spin 1s linear infinite',
                        '@keyframes spin': {
                          '0%': { transform: 'rotate(0deg)' },
                          '100%': { transform: 'rotate(360deg)' },
                        },
                      }}
                    />
                  </Box>
                ) : (
                  'Sign Up'
                )}
              </Button>
            </form>
          </div>
        </div>
      ) : (
        <Box sx={{ borderRadius: 5, backgroundColor: 'white', display: 'flex', height: '70vh', width: '80vw', alignItems: 'center', justifyContent: 'center', p: 0, boxShadow: '0 4px 8px rgba(0, 0, 0, 0.1)' }}>
          {/* Left column with centered logo */}
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'transparent', }}>
            <img src={logo} alt="See Our Designs" style={{ maxWidth: '60%', maxHeight: '60%' }} />
          </Box>

          {/* Right column with greenish background and form */}
          <Box
            sx={{
              flex: 1,
              bgcolor: '#eaf3d4',
              p: 6,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              alignItems: 'center',
              borderTopRightRadius: 20,
              borderBottomRightRadius: 20,
              height: '100%',
              boxSizing: 'border-box',
              minWidth: 0,
              minHeight: 0,
              fontFamily: 'Anek Latin'

            }}
          >
            <Box
              sx={{
                width: '95%',
                maxHeight: '100%',
                overflow: 'auto',
                display: 'flex',
                flexDirection: 'column',
                flexShrink: 1,
              }}
            >
              <Typography variant="h4" sx={{ fontFamily: 'Anek Latin', mb: 2, fontWeight: 'bold', color: '#5A6872' }}>
                Create an Account
              </Typography>
              <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <TextField
                  name="firstName"
                  label="First Name"
                  variant="outlined"
                  required
                  sx={{
                    backgroundColor: 'white',
                    borderRadius: 0,
                    '& .MuiOutlinedInput-root': {
                      '& fieldset': {
                        border: 'none',
                      },
                      '&:hover fieldset': {
                        border: 'none',
                      },
                      '&.Mui-focused fieldset': {
                        border: 'none',
                      },
                    },
                  }}
                  fullWidth
                  onChange={handleChange}
                />
                <TextField
                  name="lastName"
                  label="Last Name"
                  required
                  variant="outlined"
                  sx={{
                    backgroundColor: 'white',
                    borderRadius: 0,
                    '& .MuiOutlinedInput-root': {
                      '& fieldset': {
                        border: 'none',
                      },
                      '&:hover fieldset': {
                        border: 'none',
                      },
                      '&.Mui-focused fieldset': {
                        border: 'none',
                      },
                    },
                  }}
                  fullWidth

                  onChange={handleChange}
                />
                <TextField
                  name="phone"
                  label="Phone Number"
                  variant="outlined"
                  fullWidth
                  sx={{
                    backgroundColor: 'white',
                    borderRadius: 0,
                    '& .MuiOutlinedInput-root': {
                      '& fieldset': {
                        border: 'none',
                      },
                      '&:hover fieldset': {
                        border: 'none',
                      },
                      '&.Mui-focused fieldset': {
                        border: 'none',
                      },
                    },
                  }}

                  required
                  onChange={handleChange}
                />
                <TextField
                  type="email"
                  name="email"
                  label="Email"
                  variant="outlined"
                  required
                  fullWidth

                  sx={{
                    backgroundColor: 'white',
                    borderRadius: 0,
                    '& .MuiOutlinedInput-root': {
                      '& fieldset': {
                        border: 'none',
                      },
                      '&:hover fieldset': {
                        border: 'none',
                      },
                      '&.Mui-focused fieldset': {
                        border: 'none',
                      },
                    },
                  }}

                  onChange={handleChange}
                />
                <TextField
                  type="password"
                  name="password"
                  label="Password"
                  variant="outlined"
                  fullWidth

                  color='#B0B0B0'
                  required
                  sx={{
                    backgroundColor: 'white',
                    borderRadius: 0,
                    '& .MuiOutlinedInput-root': {
                      '& fieldset': {
                        border: 'none',
                      },
                      '&:hover fieldset': {
                        border: 'none',
                      },
                      '&.Mui-focused fieldset': {
                        border: 'none',
                      },
                    },
                  }}

                  onChange={handleChange}
                />
                <Button
                  type="submit"
                  variant="outlined"
                  disabled={loading}
                  sx={{
                    borderColor: 'rgb(167, 198, 103)',
                    borderWidth: '2.5px',
                    color: 'rgb(167, 198, 103)',
                    borderRadius: '15px',
                    textTransform: 'none',
                    marginTop: 2,
                    width: '13rem',
                    alignSelf: 'center',
                    fontWeight: '500',
                    fontSize: '1.1rem',
                    py: 0.75,
                    '&:hover': {
                      borderColor: 'rgb(157, 201, 70))',
                      color: 'rgb(157, 201, 70)',
                      backgroundColor: 'rgba(157, 201, 70, 0.57))',
                    },
                  }}
                >
                  {loading ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <span>Creating</span>
                      <Box
                        component="span"
                        sx={{
                          width: 16,
                          height: 16,
                          border: '2px solid rgb(167, 198, 103)',
                          borderTop: '2px solid transparent',
                          borderRadius: '50%',
                          animation: 'spin 1s linear infinite',
                          '@keyframes spin': {
                            '0%': { transform: 'rotate(0deg)' },
                            '100%': { transform: 'rotate(360deg)' },
                          },
                        }}
                      />
                    </Box>
                  ) : (
                    'Sign Up'
                  )}
                </Button>
              </Box>
            </Box>
          </Box>
        </Box>
      )}
    </Container>
  );
}

export default Signup;