import React, { useState } from 'react';
import logo from '../components/images/sodtf logo dark stacked.png';
import { useNavigate, Link } from 'react-router-dom';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../firebase';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getFirestore, doc, getDoc } from 'firebase/firestore';

import { Container, Typography, TextField, Button, Paper, Box } from '@mui/material';
import { CircularProgress } from '@mui/material';
import { getAuth } from "firebase/auth";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";

function Login() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const params = new URLSearchParams(window.location.search);
  const returnUrl = params.get('returnUrl');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    // Support for Firebase Functions Emulator on localhost
    try {
      if (isLogin) {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        // Force token refresh
        await userCredential.user.getIdToken(true);
        const token = await userCredential.user.getIdToken();
        localStorage.setItem('token', token);

        // Give Firebase a moment to finalize auth
        await new Promise(resolve => setTimeout(resolve, 500));

        const db = getFirestore();
        const userDocRef = doc(db, 'users', userCredential.user.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists() && userDocSnap.data().role === 1) {
          const grantAdmin = httpsCallable('grantAdminClaimIfEligible');
          try {
            await grantAdmin();
          } catch (e) {
          }
        }

        const destination = returnUrl || '/';
        if (destination.startsWith('http')) {
          window.location.href = destination;
          setIsLoading(false);
          return;
        }
        navigate(destination);
      } else {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const token = await userCredential.user.getIdToken();
        localStorage.setItem('token', token);

        const destination = returnUrl || '/';
        if (destination.startsWith('http')) {
          window.location.href = destination;
          setIsLoading(false);
          return;
        }
        navigate(destination);
      }
    } catch (err) {
      setError(err.message);
      setIsLoading(false);
      return;
    }
    setIsLoading(false);
  };

  return (
    <Container
      maxWidth="lg"
      disableGutters
      sx={{
        display: 'flex',
        position: 'relative',
        margin: '0 auto',
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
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
              LOGIN
            </Typography>
            {error && <Typography color="error" align="center" sx={{ width: '100%', textAlign: 'center' }}>{error}</Typography>}
            <div component="form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '80%', zIndex: -1 }}>
              <TextField
                fullWidth
                label="Email"
                type="email"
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                margin="normal"
              />
              <TextField
                fullWidth
                label="Password"
                type="password"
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                margin="normal"
              />
              <Button
                type="submit"
                fullWidth
                variant="outlined"
                disabled={isLoading}
                sx={{
                  borderColor: 'rgb(167, 198, 103)',
                  borderWidth: '2.5px',
                  color: 'rgb(167, 198, 103)',
                  borderRadius: '15px',
                  textTransform: 'none',
                  marginTop: 4,
                  width: '15rem',
                  alignSelf: 'center',
                  fontWeight: '500',
                  fontSize: '1.1rem',
                  py: 0.75,
                  '&:hover': {
                    borderColor: 'rgb(157, 201, 70))',
                    color: 'rgb(157, 201, 70)',
                    backgroundColor: 'rgba(157, 201, 70, 0.57))',
                  },
                }}>
                {isLoading ? <CircularProgress size={24} color="inherit" /> : 'Log In'}
              </Button>
              <Typography
                variant="body1"
                align="center"
                sx={{
                  justifySelf: 'center',
                  mt: 2,
                  mb: 2,
                  width: '18rem',
                  color: '#5A6872',
                  fontFamily: 'Anek Latin',
                  textAlign: 'center',
                  fontSize: '1.1rem',
                  flexDirection: 'column',
                  alignItems: 'center'
                }}
              >
                Don't have an account?
                <Button component={Link} to={returnUrl ? `/signup?returnUrl=${encodeURIComponent(returnUrl)}` : "/signup"} sx={{ m: 0, color: 'rgb(167, 198, 103)' }}>
                  Sign Up
                </Button>
                to save your information for fast reorders!
              </Typography>
            </div>

          </div>
        </div>
      ) : (
        <Box sx={{ borderRadius: 5, backgroundColor: 'white', display: 'flex', height: '70vh', width: '80vw', alignItems: 'center', justifyContent: 'center', p: 0, boxShadow: '0 4px 8px rgba(0, 0, 0, 0.1)' }}>
          {/* Left side with logo */}
          <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'transparent', }}>
            <img src={logo} alt="See Our Designs" style={{ maxWidth: '60%', maxHeight: '60%' }} />
          </Box>

          {/* Right side with login form */}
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
            <Typography
              variant="h4"
              gutterBottom
              align="center"
              sx={{
                fontFamily: 'Anek Latin',
                mb: 0,
                fontWeight: 'bold',
                color: '#5A6872',
                textAlign: 'center',
                width: '100%',
              }}
            >
              LOGIN
            </Typography>
            {error && <Typography color="error" align="center" sx={{ width: '100%', textAlign: 'center' }}>{error}</Typography>}
            <Box component="form" onSubmit={handleSubmit} sx={{ mt: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', width: '80%' }}>
              <TextField
                fullWidth
                label="Email"
                type="email"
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                margin="normal"
              />
              <TextField
                fullWidth
                label="Password"
                type="password"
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                margin="normal"
              />
              <Button
                type="submit"
                fullWidth
                variant="outlined"
                disabled={isLoading}
                sx={{
                  borderColor: 'rgb(167, 198, 103)',
                  borderWidth: '2.5px',
                  color: 'rgb(167, 198, 103)',
                  borderRadius: '15px',
                  textTransform: 'none',
                  marginTop: 4,
                  width: '15rem',
                  alignSelf: 'center',
                  fontWeight: '500',
                  fontSize: '1.1rem',
                  py: 0.75,
                  '&:hover': {
                    borderColor: 'rgb(157, 201, 70))',
                    color: 'rgb(157, 201, 70)',
                    backgroundColor: 'rgba(157, 201, 70, 0.57))',
                  },
                }}>
                {isLoading ? <CircularProgress size={24} color="inherit" /> : 'Log In'}
              </Button>
              <Typography
                variant="body1"
                align="center"
                sx={{
                  justifySelf: 'center',
                  mt: 4,
                  width: '18rem',
                  color: '#5A6872',
                  fontFamily: 'Anek Latin',
                  textAlign: 'center',
                  fontSize: '1.1rem',
                  flexDirection: 'column',
                  alignItems: 'center'
                }}
              >
                Don't have an account?
                <Button component={Link} to={returnUrl ? `/signup?returnUrl=${encodeURIComponent(returnUrl)}` : "/signup"} sx={{ m: 0, color: 'rgb(167, 198, 103)' }}>
                  Sign Up
                </Button>
                to save your information for fast reorders!
              </Typography>
            </Box>
          </Box>
        </Box>
      )}
    </Container>
  );
}

export default Login;