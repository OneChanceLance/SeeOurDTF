import { doc, getDoc, Timestamp, updateDoc, increment, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import React, { useState, useRef } from 'react';
import { auth } from '../firebase';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Typography, Paper, Divider, Button, CircularProgress, TextField, Grid } from '@mui/material';
import { Elements, useStripe, useElements, PaymentRequestButtonElement } from '@stripe/react-stripe-js';
import { stripePromise } from '../stripe';

import { changeDpiDataUrl } from 'changedpi';
import { getStorage, ref, uploadString, getDownloadURL } from 'firebase/storage';

/**
 * @typedef {Object} Window
 * @property {function(...any): void} gtag
 */

/**
 * @type {function(...any): void}
 */
const gtag = window.gtag || function () { };


// Error code to user-visible message mapping
const ERROR_MESSAGES = {
  PAYMENT_INTENT_FAILED: 'Payment could not be processed. Please try again or use a different card.',
  NETWORK_ERROR: 'Network error occurred. Check your connection and try again.',
  SESSION_UNAVAILABLE: 'Payment session unavailable. Please wait a moment and retry.',
  ORDER_SUBMIT_FAILED: 'Failed to submit order. Please contact support.',
  // add more codes as needed
};

const Checkout = () => {
  const { state } = useLocation(); // Grab the data sent through navigate
  const {
    totalImages = 0,
    totalSquareInches = 0,
    canvasImages = [],
    pictures = [],
    costPerInch: incomingRate,
  } = state || {};

  const navigate = useNavigate();

  const [costPerInch, setCostPerInch] = useState(incomingRate || 0.04);
  const [net30Approved, setNet30Approved] = useState(false);

  const [chargeStripeFee, setChargeStripeFee] = useState(true);
  const stripe = useStripe();

  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [showPreviews, setShowPreviews] = useState(false);
  const [enlargedPreview, setEnlargedPreview] = useState(false)
  const [discountPercent, setDiscountPercent] = useState(0);
  const [showSuccessOverlay, setShowSuccessOverlay] = useState(false);
  // Error overlay state
  const [showErrorOverlay, setShowErrorOverlay] = useState(false);
  const [errorCode, setErrorCode] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [paymentRequest, setPaymentRequest] = useState(null);
  const [paymentRequestSupported, setPaymentRequestSupported] = useState(false);
  const [authLoaded, setAuthLoaded] = useState(false);

  // Ref to track if Stripe elements have been mounted
  const stripeElementsMounted = useRef(false);

  function roundMoney(value) {
    const thousandths = Math.floor((value * 1000) % 10);
    if (thousandths >= 5) {
      return Math.ceil(value * 100) / 100; // round up
    } else {
      return Math.floor(value * 100) / 100; // round down
    }
  }

  // Fetch user discount on mount, but wait for auth.currentUser to be defined

  React.useEffect(() => {
    const mountCardElements = () => {
      if (!stripe || !elements || stripeElementsMounted.current) return;
      stripeElementsMounted.current = true;

      const cardNumber = elements.create('cardNumber');
      const cardExpiry = elements.create('cardExpiry');
      const cardCvc = elements.create('cardCvc');
      const postalCode = elements.create('postalCode');

      cardNumber.mount('#card-number');
      cardExpiry.mount('#card-expiry');
      cardCvc.mount('#card-cvc');
      postalCode.mount('#card-zip');
    };

    if (!net30Approved && authLoaded) {
      setTimeout(() => {
        mountCardElements();
      }, 0);
    }
  }, [stripe, elements, authLoaded, net30Approved]);

  React.useEffect(() => {
    const waitForAuth = async () => {
      while (!auth.currentUser) {
        await new Promise((res) => setTimeout(res, 100));
      }

      const uid = auth.currentUser.uid;
      const docRef = doc(db, 'users', uid);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data?.discount) setDiscountPercent(data.discount);
        if (data?.rate) setCostPerInch(data.rate);
        if (data?.net30Approved) setNet30Approved(data.net30Approved);
        const chargeStripeFee = data?.stripeFee ?? true;
        setChargeStripeFee(chargeStripeFee);
        console.log("📦 Loaded user data:", data);
        setAuthLoaded(true);

      }
    };

    waitForAuth();

    // Setup PaymentRequest for Apple Pay / Google Pay
    const setupPaymentRequest = async () => {
      if (!stripe) return;

      const baseTotal = state.totalCost || 0;
      const totalWithFee = chargeStripeFee ? baseTotal * 1.03 : baseTotal;

      const pr = stripe.paymentRequest({
        country: 'US',
        currency: 'usd',
        total: {
          label: net30Approved ? 'SODTF Net30 Order' : 'SODTF Stripe Order',
          amount: Math.round(totalWithFee * 100),
        },
        requestPayerName: true,
        requestPayerEmail: true,
      });

      const result = await pr.canMakePayment();
      if (result) {
        setPaymentRequest(pr);
        setPaymentRequestSupported(true);
      }
    };

    setupPaymentRequest();

    // Mount individual Stripe card elements (after PaymentRequest setup)
    const mountCardElements = () => {
      if (!stripe || !elements || stripeElementsMounted.current) return;
      stripeElementsMounted.current = true;

      const cardNumber = elements.create('cardNumber');
      const cardExpiry = elements.create('cardExpiry');
      const cardCvc = elements.create('cardCvc');
      const postalCode = elements.create('postalCode');

      cardNumber.mount('#card-number');
      cardExpiry.mount('#card-expiry');
      cardCvc.mount('#card-cvc');
      postalCode.mount('#card-zip');
    };

    // Ensure Stripe elements mount after setup, only if net30Approved is false and authLoaded is true,
    // and defer mounting until DOM is ready.
    if (!net30Approved && authLoaded) {
      setTimeout(() => {
        mountCardElements();
      }, 0);
    }

  }, [stripe, elements]);


  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!net30Approved && (!stripe || !elements)) return;

    setLoading(true);

    const storage = getStorage();
    const userId = auth.currentUser?.uid || 'anonymous';
    const uploadedImageURLs = [];

    for (let i = 0; i < canvasImages.length; i++) {
      const image = canvasImages[i];
      const imageData = typeof image === 'string' ? image : image.url;

      if (imageData.startsWith("https://") && imageData.includes("firebasestorage.googleapis.com")) {
        uploadedImageURLs.push(imageData); // Already uploaded, just reuse URL
        continue;
      }

      const filePath = `orders/${userId}/${Date.now()}_${i}.png`;
      const storageRef = ref(storage, filePath);
      let dataUrl = typeof image === 'string' ? image : image.url;
      // Normalize to data URL
      if (!dataUrl.startsWith('data:')) {
        const resp = await fetch(dataUrl);
        const blob = await resp.blob();
        dataUrl = await new Promise(res => {
          const reader = new FileReader();
          reader.onload = () => res(reader.result);
          reader.readAsDataURL(blob);
        });
      }
      // Rewrite PNG to 300 DPI using change-dpi and upload
      const newDataUrl = await changeDpiDataUrl(dataUrl, 300);
      await uploadString(storageRef, newDataUrl, 'data_url');
      const downloadURL = await getDownloadURL(storageRef);
      uploadedImageURLs.push(downloadURL);
      continue;
    }

    for (let i = 0; i < pictures.length; i++) {
      const picture = pictures[i];
      const imageData = picture.file;
      if (
        imageData &&
        imageData.startsWith("https://") &&
        imageData.includes("firebasestorage.googleapis.com")
      ) {
        continue; // Already uploaded
      }
      if (!imageData) continue;
      const pictureName = picture.name || `${Date.now()}_${i}.png`;
      const filePath = `pictures/${userId}/${pictureName}`;
      const storageRef = ref(storage, filePath);
      let dataUrl = picture.file;
      // Normalize to data URL
      if (!dataUrl.startsWith('data:')) {
        const resp = await fetch(dataUrl);
        const blob = await resp.blob();
        dataUrl = await new Promise(res => {
          const reader = new FileReader();
          reader.onload = () => res(reader.result);
          reader.readAsDataURL(blob);
        });
      }
      // Upload picture without metadata injection
      await uploadString(storageRef, dataUrl, 'data_url');
      const downloadURL = await getDownloadURL(storageRef);
      picture.file = downloadURL;
      continue;
    }

    console.log("✅ net30Approved:", net30Approved);
    if (net30Approved) {
      // Use state.totalCost for pictureSubtotal


      const pictureSubtotal = state.totalCost || 0;
      console.log("💸 Subtotal before discount:", pictureSubtotal);

      // Apply thousandths rounding to subtotal
      const localSubtotal = roundMoney(pictureSubtotal);
      console.log("🔻 Subtotal:", localSubtotal);

      // Apply thousandths rounding to stripe fee
      const stripeFee = chargeStripeFee
        ? roundMoney(localSubtotal * 0.03)
        : 0;
      console.log("💳 Stripe fee included?", chargeStripeFee, "→ Stripe fee:", stripeFee);

      // Apply thousandths rounding to final total
      const localTotal = roundMoney(localSubtotal + stripeFee);
      console.log("🧮 Stripe Total (subtotal + stripeFee):", localTotal);
      console.log("🧮 Net 30 Total:", localTotal);

      const token = await auth.currentUser.getIdToken();

      const orderPayload = {
        customerId: auth.currentUser?.uid || 'unknown',
        images: uploadedImageURLs,
        quantity: canvasImages.length,
        rate: costPerInch,
        subtotal: localSubtotal,
        // discount: discountPercent, // discount no longer included unless needed later
        total: localTotal,
        amountPaid: 0,
        invoiceNumber: Date.now().toString(),
        paymentTerms: 'Net 30',
        pictures,
      };
      console.log('Pictures array being sent to SubmitOrder:', pictures);

      const orderRes = await fetch('https://submitorder-7tdimhpb4a-uc.a.run.app', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(orderPayload)
      });

      if (!orderRes.ok) throw new Error('Failed to submit Net 30 order');
      // Fire Google Analytics purchase event
      gtag('event', 'purchase', {
        transaction_id: orderPayload.invoiceNumber.toString(),
        value: localTotal,
        currency: 'USD',
      });
      setShowSuccessOverlay(true);
      setLoading(false);
      return;
    }

    try {
      // Use state.totalCost for pictureSubtotal
      const pictureSubtotal = state.totalCost || 0;
      console.log("💸 Subtotal before discount:", pictureSubtotal);

      // Apply thousandths rounding to subtotal
      const localSubtotal = roundMoney(pictureSubtotal);
      console.log("🔻 Subtotal:", localSubtotal);

      // Apply thousandths rounding to stripe fee (only if enabled)
      const stripeFee = chargeStripeFee ? roundMoney(localSubtotal * 0.03) : 0;
      console.log("💳 Stripe fee included?", chargeStripeFee, "→ Stripe fee:", stripeFee);

      // Apply thousandths rounding to final total
      const localTotal = roundMoney(localSubtotal + stripeFee);
      console.log("🧮 Stripe Total (subtotal + stripeFee):", localTotal);

      // Log structured breakdown
      console.log("💰 Calculated totals:", {
        subtotal: localSubtotal,
        stripeFee,
        total: localTotal
      });

      const token = await auth.currentUser.getIdToken();
      const intentRes = await fetch('https://createpaymentintent-7tdimhpb4a-uc.a.run.app', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          amount: Math.round(localTotal * 100),
          name,
          email: auth.currentUser?.email || '',
        })
      });
      if (!intentRes.ok) throw new Error('Failed to create payment intent');
      const { clientSecret, id: paymentIntentId } = await intentRes.json();

      // Confirm the payment using Stripe.js
      const result = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: elements.getElement('cardNumber'),
          billing_details: {
            name,
          }
        }
      });

      if (result.error) {
        const code = result.error.code || 'PAYMENT_INTENT_FAILED';
        throw { code, message: result.error.message || 'Payment confirmation failed' };
      }

      if (result.paymentIntent.status !== 'succeeded') {
        throw { code: 'PAYMENT_INTENT_FAILED', message: 'Payment not confirmed' };
      }
      console.log('Bearer token:', token);
      // Submit order
      const orderPayload = {
        customerId: auth.currentUser?.uid || 'unknown',
        images: uploadedImageURLs,
        quantity: canvasImages.length,
        rate: costPerInch,
        subtotal: localSubtotal,
        // discount: discountPercent, // discount no longer included unless needed later
        total: localTotal,
        paymentTerms: 'Stripe',
        amountPaid: localTotal,
        pictures,
        invoiceNumber: Date.now().toString(),
        paymentIntentId,
        createdAt: new Date().toISOString()
      };
      const orderRes = await fetch('https://submitorder-7tdimhpb4a-uc.a.run.app', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(orderPayload)
      });
      if (!orderRes.ok) throw { code: 'ORDER_SUBMIT_FAILED', message: 'Failed to submit order' };
      // Fire Google Analytics purchase event
      gtag('event', 'purchase', {
        transaction_id: orderPayload.invoiceNumber,
        value: localTotal,
        currency: 'USD',
      });
      setShowSuccessOverlay(true);
      navigate('/');
    } catch (err) {
      console.error('Error in checkout:', err);
      const code = err.code || 'ORDER_SUBMIT_FAILED';
      setErrorCode(code);
      setErrorMessage(ERROR_MESSAGES[code] || err.message || 'An unexpected error occurred.');
      setShowErrorOverlay(true);
    } finally {
      setLoading(false);
    }
  };

  // Overlay for loading
  return (
    <div style={{
      height: 'stretch',
    }}>

      {loading && (
        <Box sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(0, 0, 0, 0.6)',
          zIndex: 1300,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'white',
          textAlign: 'center',
        }}>
          <Box sx={{
            width: '16px',
            height: '16px',
            borderRadius: '50%',
            backgroundColor: '#00e676',
            marginBottom: 2,
          }} />
          <Typography variant="h6">Processing, please do not close the tab.</Typography>
        </Box>
      )}
      {showSuccessOverlay && (
        <Box sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          zIndex: 1301,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
        }}>
          <Box sx={{
            backgroundColor: '#ffffff',
            padding: '2.5rem 3rem',
            borderRadius: '12px',
            boxShadow: '0px 6px 30px rgba(0,0,0,0.4)',
            maxWidth: '500px',
            textAlign: 'center',
            fontFamily: 'Anek Latin',
            color: '#333',
          }}>
            <Typography variant="h4" sx={{ mb: 2, fontFamily: 'Anek Latin', color: '#A7C667', fontWeight: 'bold' }}>
              Success!
            </Typography>
            <Typography variant="h6" sx={{ fontFamily: 'Anek Latin', mb: 1, color: '#5A6872' }}>
              Your payment and order have been successfully processed.
            </Typography>
            <Typography variant="body1" sx={{ fontFamily: 'Anek Latin', mb: 3, color: '#5A6872' }}>
              Thank you for your order. You’ll receive a confirmation email shortly and your invoice will be attached to your account.
            </Typography>
            <Button
              variant="contained"
              color="primary"
              sx={{
                mb: 1,
                backgroundColor: '#A7C667',
                color: 'white',
                borderRadius: '8px',
                px: 3,
                py: 0,
                fontWeight: '1000',
                fontFamily: 'Anek Latin',
                fontSize: '1.4rem',
                textTransform: 'uppercase',
                '&:hover': {
                  backgroundColor: '#A7C667',
                }
              }}
              onClick={() => navigate('/')}
            >
              Return Home
            </Button>
          </Box>
        </Box>
      )}
      {showErrorOverlay && (
        <Box sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          zIndex: 1301,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
        }}>
          <Box sx={{
            backgroundColor: '#ffffff',
            padding: '2.5rem 3rem',
            borderRadius: '12px',
            boxShadow: '0px 6px 30px rgba(0,0,0,0.4)',
            maxWidth: '500px',
            textAlign: 'center',
            fontFamily: 'Anek Latin',
            color: '#333',
          }}>
            <Typography variant="h4" sx={{ mb: 2, fontFamily: 'Anek Latin', color: '#D32F2F', fontWeight: 'bold' }}>
              Error {errorCode}
            </Typography>
            <Typography variant="body1" sx={{ fontFamily: 'Anek Latin', mb: 3, color: '#5A6872' }}>
              {errorMessage}
            </Typography>
            <Button
              variant="contained"
              color="primary"
              sx={{
                backgroundColor: '#D32F2F',
                color: 'white',
                borderRadius: '8px',
                px: 3,
                py: 0,
                fontWeight: '1000',
                fontFamily: 'Anek Latin',
                fontSize: '1.4rem',
                textTransform: 'uppercase',
                '&:hover': { backgroundColor: '#C62828' },
              }}
              onClick={() => {
                setShowErrorOverlay(false);
              }}
            >
              Close
            </Button>
          </Box>
        </Box>
      )}
      <Box
        sx={{
          display: 'flex',
          border: '4px solid #94C940',
          flexDirection: 'column',
          boxShadow: '0px 6px 30px rgba(0,0,0,0.2)',
          backgroundColor: '#f4f4f4ff',
          borderRadius: 3,
          gap: 4,
          flexWrap: 'wrap',
          maxWidth: "60rem",
          width: "70%",
          height: 'max-content',
          margin: '0 auto',
          marginTop: '1rem',
          color: '#5A6872',
          fontFamily: 'Anek Latin',
          position: 'relative' // Add this to position the back button
        }}>

        <Button
          onClick={() => {
            const params = new URLSearchParams(window.location.search);
            const sessionId = params.get('sessionId');
            navigate(`/dtf-sheet-builder?sessionId=${encodeURIComponent(sessionId)}`, {
              state: {
                sessionId: state.sessionId,
                pictures: pictures,
                canvasImages: canvasImages
              }
            });
          }}
          sx={{
            position: 'absolute',
            top: '1.5rem',
            left: '1.5rem',
            backgroundColor: '#5A6872',
            fontFamily: 'Anek Latin',
            fontSize: '1rem',
            fontWeight: 1000,
            color: 'white',
            '&:hover': {
              backgroundColor: '#2e2e2eff',
            }
          }}
        >
          Back
        </Button>

        <div>
          <h1>Order Summary</h1>
        </div>
        <Divider sx={{ my: -4, color: '#5A6872' }}></Divider>
        <Grid container spacing={2} sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Box sx={{ flex: 1, minWidth: 300 }}>
            <Box sx={{
              p: 3,
              flex: 1,               // let this grow to fill</div>
              display: 'flex',       // make it a flex column
              flexDirection: 'column',
              justifyContent: 'space-between',
              fontSize: '1.3rem' // space the content & the button apart
            }}>
              <p>Total pictures: {pictures.reduce((acc, pic) => acc + (pic.quantity || 1), 0)}</p>
              <p>
                Cost per Square Inch: ${costPerInch.toFixed(2)}
              </p>
              {chargeStripeFee && (
                <p>Stripe Fee: ${roundMoney(state.totalCost * 0.03).toFixed(2)}</p>
              )}

              <Box>
                <hr width="50%" />
              </Box>
              <Typography variant="h6">
                Total Cost: ${(state.totalCost * (chargeStripeFee ? 1.03 : 1)).toFixed(2)}
              </Typography>

              <Box sx={{ mt: 5 /* optional gap */ }}>
                <Button
                  variant="contained"
                  onClick={() => setShowPreviews((prev) => !prev)}
                  sx={{
                    mb: 1,
                    mt: 2,
                    backgroundColor: '#5A6872',
                    color: 'white',
                    borderRadius: '8px',
                    px: 3,
                    py: 0,
                    fontWeight: '1000',
                    fontFamily: 'Anek Latin',
                    fontSize: '1.4rem',
                    textTransform: 'uppercase',
                    '&:hover': {
                      backgroundColor: '#2e2e2eff',
                    }
                  }}
                >
                  {showPreviews ? "Hide Canvas" : "View Canvas"}
                </Button>
              </Box>

              {showPreviews && (
                <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                  {canvasImages.length > 0 ? (
                    canvasImages.map((img, index) => {
                      const imageUrl = typeof img === 'string' ? img : img.url;
                      return (
                        <Box key={index} sx={{ width: 'calc(33.33% - 16px)', minWidth: 180 }}>
                          <img
                            src={imageUrl}
                            alt={`Canvas Preview ${index + 1}`}
                            style={{ width: '100%', height: 'auto', border: '1px dashed #23232346', cursor: 'pointer' }}
                            onClick={() => setEnlargedPreview(imageUrl)}
                          />
                        </Box>
                      );
                    })
                  ) : (
                    <Typography variant="body2">No previews available</Typography>
                  )}
                </Box>
              )}
              {/* Enlarged preview overlay */}
              {enlargedPreview && (
                <Box
                  onClick={() => setEnlargedPreview(false)}
                  sx={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    width: '100vw',
                    height: '100vh',
                    backgroundColor: 'rgba(0,0,0,0.8)',
                    zIndex: 1302,
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <img
                    src={enlargedPreview}
                    alt="Enlarged Preview"
                    style={{ maxWidth: '90%', maxHeight: '90%', border: '4px solid white', borderRadius: '12px' }}
                  />
                </Box>
              )}
            </Box>
          </Box>

          {!authLoaded && (
            <Box sx={{ flex: 1, minWidth: 300, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <CircularProgress size={48} sx={{ color: '#94C940' }} />
            </Box>
          )}

          {authLoaded && !net30Approved && (
            <Box sx={{ flex: 1, minWidth: 300 }}>
              <Box sx={{ p: 3, backgroundColor: "transparent" }}>
                <h2 color='#5A6872' style={{ margin: '0 auto' }}>Enter Payment Info</h2>

                <form onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Box sx={{
                    borderRadius: 2,
                    padding: 2,
                    mt: 1,
                    backgroundColor: 'transparent'

                  }}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 2 }}>

                      <Box id="card-number" sx={{ border: '2px solid #adb4baff', borderRadius: 2, p: 1, backgroundColor: 'white' }} />
                      <TextField
                        required
                        placeholder="Name on Card"
                        id='card-holder-name'
                        variant="outlined"
                        value={name}
                        onChange={(e) => setName(e.target.value)}

                        sx={{
                          mb: 2,
                          height: '20px',
                          borderRadius: 2,
                          '& .MuiOutlinedInput-root': { backgroundColor: 'white', height: '40px', color: '#000000', },
                          '& .MuiInputBase-input': { padding: '5px 5px 5px 5px', borderRadius: 2, border: '2px solid #adb4baff', color: '#000000', fontFamily: 'Anek Latin', fontSize: '1em' },
                          '& .MuiOutlinedInput-notchedOutline': { border: '#000000' },
                        }}
                      />
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        <Box id="card-expiry" sx={{ flex: 1, border: '2px solid #adb4baff', borderRadius: 2, p: 1, backgroundColor: 'white' }} />
                        <Box id="card-cvc" sx={{ flex: 1, border: '2px solid #adb4baff', borderRadius: 2, p: 1, backgroundColor: 'white' }} />
                      </Box>
                      <Box id="card-zip" sx={{ border: '2px solid #adb4baff', borderRadius: 2, p: 1, backgroundColor: 'white' }} />
                    </Box>
                  </Box>
                  <Button
                    fullWidth
                    variant="contained"
                    color="primary"
                    type="submit"
                    disabled={loading || !stripe || !elements}
                    onClick={handleSubmit}
                    sx={{
                      backgroundColor: '#94C940',
                      color: 'white',
                      borderRadius: { xs: '13px', sm: '8px' },
                      py: 0.5,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      fontFamily: 'Anek Latin',
                      fontSize: '1.45rem',
                      '&:hover': { backgroundColor: '#94C940' },
                    }}
                  >
                    {loading ? <CircularProgress size={24} color="inherit" /> : 'Submit Order'}
                  </Button>
                </form>
              </Box>
            </Box>
          )}
          {authLoaded && net30Approved && (
            <Box
              sx={{
                flex: 1,
                minWidth: 300,
                minHeight: '20%',
                display: 'flex',         // make outer box flex
                flexDirection: 'column',
              }}
            >
              <Box
                component="form"
                sx={{
                  p: 3,
                  flex: 1,               // let this grow to fill
                  display: 'flex',       // make it a flex column
                  flexDirection: 'column',
                  justifyContent: 'space-between', // space the content & the button apart
                }}
              >
                <Box>
                  <Typography variant="h5" gutterBottom>
                    Submit Order with Net30
                  </Typography>
                  <Box>
                    You are approved for Net30, so you can submit your order without
                    immediate payment. Your invoice will be retrievable via Freshbooks
                    and attached to your account.
                  </Box>
                </Box>

                {/* This Box wraps the button and sits at the bottom */}
                <Box sx={{ mt: 2 /* optional gap */ }}>
                  <Button
                    fullWidth
                    variant="contained"
                    color="primary"
                    type="submit"
                    disabled={loading}
                    onClick={handleSubmit}
                    sx={{
                      backgroundColor: '#94C940',
                      color: 'white',
                      borderRadius: { xs: '13px', sm: '8px' },
                      py: 1,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      fontFamily: 'Anek Latin',
                      fontSize: '1.45rem',
                      '&:hover': { backgroundColor: '#94C940' },
                    }}
                  >
                    {loading ? <CircularProgress size={24} color="inherit" /> : 'Submit Order'}
                  </Button>
                </Box>
              </Box>
            </Box>
          )}
        </Grid>
      </Box>
    </div >
  );
};

export default function CheckoutPage() {
  return (
    <Elements stripe={stripePromise}>
      <Checkout />
    </Elements>
  );
}
