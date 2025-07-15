import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import React, { useState, useRef } from 'react';
import { auth } from '../firebase';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Typography, Paper, Divider, Button, CircularProgress, TextField } from '@mui/material';
import { Elements, useStripe, useElements, PaymentRequestButtonElement } from '@stripe/react-stripe-js';
import { stripePromise } from '../stripe';

import { changeDpiDataUrl } from 'changedpi';
import { getStorage, ref, uploadString, getDownloadURL } from 'firebase/storage';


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
  const [discountPercent, setDiscountPercent] = useState(0);
  const [showSuccessOverlay, setShowSuccessOverlay] = useState(false);
  const [paymentRequest, setPaymentRequest] = useState(null);
  const [paymentRequestSupported, setPaymentRequestSupported] = useState(false);

  // Ref to track if Stripe elements have been mounted
  const stripeElementsMounted = useRef(false);

  // Fetch user discount on mount, but wait for auth.currentUser to be defined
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
    mountCardElements();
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
      const localSubtotal = Math.round(pictureSubtotal * 100) / 100;
      console.log("🔻 Subtotal:", localSubtotal);
      const stripeFee = chargeStripeFee ? Math.round(localSubtotal * 0.03 * 100) / 100 : 0;
      console.log("💳 Stripe fee included?", chargeStripeFee, "→ Stripe fee:", stripeFee);
      const localTotal = Math.round((localSubtotal + stripeFee) * 100) / 100;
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
      setShowSuccessOverlay(true);
      setLoading(false);
      return;
    }

    try {
      // Use state.totalCost for pictureSubtotal
      const pictureSubtotal = state.totalCost;
      console.log("💸 Subtotal before discount:", pictureSubtotal);
      const localSubtotal = Math.round(pictureSubtotal * 100) / 100;
      console.log("🔻 Subtotal:", localSubtotal);
      const stripeFee = chargeStripeFee ? Math.round(localSubtotal * 0.03 * 100) / 100 : 0;
      console.log("💳 Stripe fee included?", chargeStripeFee, "→ Stripe fee:", stripeFee);
      const localTotal = Math.round((localSubtotal + stripeFee) * 100) / 100;
      console.log("🧮 Stripe Total (subtotal + stripeFee):", localTotal);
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
        throw new Error(result.error.message || 'Payment confirmation failed');
      }

      if (result.paymentIntent.status !== 'succeeded') {
        throw new Error('Payment not confirmed');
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
      if (!orderRes.ok) throw new Error('Failed to submit order');

      setShowSuccessOverlay(true);
      navigate('/');
    } catch (err) {
      console.error('Error in checkout:', err);
      alert(err.message || 'Payment/order error');
    } finally {
      setLoading(false);
    }
  };

  // Overlay for loading
  return (
    <>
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
      <Box sx={{ display: 'flex', gap: 4, flexWrap: 'wrap', p: 4 }}>
        <Box sx={{ flex: 1, minWidth: 300 }}>
          <Paper elevation={3} sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>Order Summary</Typography>
            <Divider sx={{ my: 2 }} />
            <Typography variant="body1">Total pictures: {pictures.reduce((acc, pic) => acc + (pic.quantity || 1), 0)}</Typography>
            <Typography variant="body1">
              Cost per Square Inch: ${costPerInch.toFixed(2)}
            </Typography>
            <Box sx={{ display: 'flex', justifyContent: 'center', my: 2 }}>
              <hr width="50%" />
            </Box>
            <Typography variant="h6" sx={{ mt: 2 }}>
              Total Cost: ${(state.totalCost * (chargeStripeFee ? 1.03 : 1)).toFixed(2)}
            </Typography>
            {chargeStripeFee && (
              <Typography variant="caption" display="block" color="text.secondary">
                Includes 3% Stripe processing fee
              </Typography>
            )}
          

            <Button
              variant="outlined"
              onClick={() => setShowPreviews((prev) => !prev)}
              sx={{ mt: 2 }}
            >
              {showPreviews ? "Hide Canvas" : "View Canvas"}
            </Button>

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
                          style={{ width: '100%', height: 'auto', borderRadius: 4 }}
                        />
                      </Box>
                    );
                  })
                ) : (
                  <Typography variant="body2">No previews available</Typography>
                )}
              </Box>
            )}
          </Paper>
        </Box>

        {!net30Approved && (
          <Box sx={{ flex: 1, minWidth: 300 }}>
            <Paper elevation={3} sx={{ p: 3 }}>
              <Typography variant="h5" gutterBottom>Payment Details</Typography>
              {/* PaymentRequestButton for Apple Pay / Google Pay */}
              {paymentRequestSupported && (
                <Box sx={{ mt: 2 }}>
                  <PaymentRequestButtonElement
                    options={{
                      paymentRequest,
                      style: {
                        paymentRequestButton: {
                          type: 'default',
                          theme: 'dark',
                          height: '40px',
                        },
                      },
                    }}
                  />
                </Box>
              )}
              <form onSubmit={handleSubmit}>
                <TextField
                  required
                  fullWidth
                  label="Name on Card"
                  variant="outlined"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  sx={{ mb: 2 }}
                />
                <Box sx={{
                  border: '2px solid #1976d2',
                  borderRadius: 2,
                  padding: 2,
                  mt: 2,
                  backgroundColor: '#f9f9f9'
                }}>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Box id="card-number" sx={{ border: '1px solid #ccc', borderRadius: 1, p: 1 }} />
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <Box id="card-expiry" sx={{ flex: 1, border: '1px solid #ccc', borderRadius: 1, p: 1 }} />
                      <Box id="card-cvc" sx={{ flex: 1, border: '1px solid #ccc', borderRadius: 1, p: 1 }} />
                    </Box>
                    <Box id="card-zip" sx={{ border: '1px solid #ccc', borderRadius: 1, p: 1 }} />
                  </Box>
                </Box>
                <Button
                  variant="contained"
                  color="secondary"
                  type="submit"
                  disabled={loading || !stripe || !elements}
                  fullWidth
                  sx={{ mt: 2 }}
                >
                  {loading ? <CircularProgress size={24} color="inherit" /> : 'Submit Payment'}
                </Button>
              </form>
            </Paper>
          </Box>
        )}
      </Box>
      {net30Approved && (
        <Box sx={{ flex: 1, minWidth: 300 }}>
          <Paper elevation={3} sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>Submit Order with Net30</Typography>
            <form onSubmit={handleSubmit}>
              <Button
                variant="contained"
                color="primary"
                type="submit"
                disabled={loading}
                fullWidth
                sx={{ mt: 2 }}
              >
                {loading ? <CircularProgress size={24} color="inherit" /> : 'Submit Order'}
              </Button>
            </form>
          </Paper>
        </Box>
      )}
    </>
  );
};

export default function CheckoutPage() {
  return (
    <Elements stripe={stripePromise}>
      <Checkout />
    </Elements>
  );
}
