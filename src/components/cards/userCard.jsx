import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Typography,
  Box,
  Icon,
  SvgIcon,
  Button,
  TextField,
  Checkbox,
  FormControlLabel,
  FormGroup,
} from "@mui/material";
import * as MuiIcons from "@mui/icons-material";
import { auth } from "../../firebase";
import { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db } from "../../firebase";
const UserCard = ({ user: initialUser }) => {
  const [user, setUser] = useState(initialUser);
  const [openPricePrompt, setOpenPricePrompt] = useState(false);
  const [rateInput, setRateInput] = useState("");

  const handleOpenPricePrompt = () => {
    setRateInput(user.rate?.toFixed(2) || "0.00");
    setOpenPricePrompt(true);
  };
  const handleClosePricePrompt = () => setOpenPricePrompt(false);

  return (
    <Box
      key={user.id}
      mb={1.5}
      borderRadius={3}
      boxShadow={3}
   sx={{backgroundColor: "rgb(30, 48, 99)"}}
    >
      <Accordion>
        <AccordionSummary expandIcon={<MuiIcons.ExpandMore />} >
          <div>
            <Typography fontWeight="normal" fontSize="1.25rem">
              {user.freshbooksClientId?.organization ||
                `${user.lastName}, ${user.firstName}`}
            </Typography>
            <Typography
              variant="body2"
              display="flex"
              alignItems="center"
              fontWeight={5}
              fontSize={"0.7rem"}
            >
              ID: {user.id}
            </Typography>
          </div>
          <Box
            ml="auto"
            justifyContent={"center"}
            display="flex"
            alignItems="center"
          >
            <Box
              px={1.5}
              py={0.5}
              borderRadius={2}
              bgcolor={
                user.role === 1
                  ? "rgb(239, 82, 82)"
                  : user.role === 2
                  ? "rgb(88, 143, 66)"
                  : "rgb(82, 142, 239)"
              }
              color="white"
              fontSize="0.75rem"
              fontWeight="bold"
              
              display="inline-block"
            >
              {user.role === 1
                ? "Admin"
                : user.role === 2
                ? "Business"
                : "Customer"}
            </Box>
          </Box>
        </AccordionSummary>
        <AccordionDetails>
          <Box
            display="flex"
            alignItems="flex-start"
            width="100%"
            justifyContent="flex-start"
            gap={3}
          >
            <Box>
              <Typography
                variant="body1"
                display="flex"
                alignItems="center"
                fontWeight={5}
              >
                <svg
                  className="w-6 h-6 text-gray-800 dark:text-white"
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  fill="none"
                  viewBox="0 0 24 24"
                  style={{ marginRight: 8 }}
                >
                  <path
                    stroke="black"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.25"
                    d="M15 9h3m-3 3h3m-3 3h3m-6 1c-.306-.613-.933-1-1.618-1H7.618c-.685 0-1.312.387-1.618 1M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm7 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"
                  />
                </svg>
                {user.freshbooksClientId?.organization ||
                  `${user.lastName}, ${user.firstName}`}
              </Typography>
              <Typography
                variant="body1"
                display="flex"
                alignItems="center"
                fontWeight={5}
              >
                <svg
                  className="w-6 h-6 text-gray-800 dark:text-white"
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  fill="none"
                  viewBox="0 0 24 24"
                  style={{ marginRight: 8 }}
                >
                  <path
                    stroke="black"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.25"
                    d="m3.5 5.5 7.893 6.036a1 1 0 0 0 1.214 0L20.5 5.5M4 19h16a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1Z"
                  />
                </svg>
                {user.email}
              </Typography>
              <Typography
                variant="body1"
                display="flex"
                alignItems="center"
                fontWeight={5}
              >
                <svg
                  className="w-6 h-6 text-gray-800 dark:text-white"
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  fill="none"
                  viewBox="0 0 24 24"
                  style={{ marginRight: 8 }}
                >
                  <path
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.25"
                    d="M8.891 15.107 15.11 8.89m-5.183-.52h.01m3.089 7.254h.01M14.08 3.902a2.849 2.849 0 0 0 2.176.902 2.845 2.845 0 0 1 2.94 2.94 2.849 2.849 0 0 0 .901 2.176 2.847 2.847 0 0 1 0 4.16 2.848 2.848 0 0 0-.901 2.175 2.843 2.843 0 0 1-2.94 2.94 2.848 2.848 0 0 0-2.176.902 2.847 2.847 0 0 1-4.16 0 2.85 2.85 0 0 0-2.176-.902 2.845 2.845 0 0 1-2.94-2.94 2.848 2.848 0 0 0-.901-2.176 2.848 2.848 0 0 1 0-4.16 2.849 2.849 0 0 0 .901-2.176 2.845 2.845 0 0 1 2.941-2.94 2.849 2.849 0 0 0 2.176-.901 2.847 2.847 0 0 1 4.159 0Z"
                  />
                </svg>
                {user.rate}/in²
              </Typography>
            </Box>
            <Box flexGrow={1} display="flex" flexDirection="column" alignItems="flex-end" gap={2}>
              <Button
                fontSize="0.875rem"
                fontWeight="medium"
                display="flex"
                alignItems="center"
                justifyContent={"right"}
                onClick={handleOpenPricePrompt}
              >
                <svg
                  className="w-6 h-6 text-gray-800 dark:text-white"
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  fill="none"
                  viewBox="0 0 24 24"
                  style={{ marginRight: 8 }}
                >
                  <path
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M8.891 15.107 15.11 8.89m-5.183-.52h.01m3.089 7.254h.01M14.08 3.902a2.849 2.849 0 0 0 2.176.902 2.845 2.845 0 0 1 2.94 2.94 2.849 2.849 0 0 0 .901 2.176 2.847 2.847 0 0 1 0 4.16 2.848 2.848 0 0 0-.901 2.175 2.843 2.843 0 0 1-2.94 2.94 2.848 2.848 0 0 0-2.176.902 2.847 2.847 0 0 1-4.16 0 2.85 2.85 0 0 0-2.176-.902 2.845 2.845 0 0 1-2.94-2.94 2.848 2.848 0 0 0-.901-2.176 2.848 2.848 0 0 1 0-4.16 2.849 2.849 0 0 0 .901-2.176 2.845 2.845 0 0 1 2.941-2.94 2.849 2.849 0 0 0 2.176-.901 2.847 2.847 0 0 1 4.159 0Z"
                  />
                </svg>
                <Typography
                  variant="body1"
                  display="flex"
                  alignItems="center"
                  fontWeight={5}
                >
                  Set Rate
                </Typography>
              </Button>
              <FormGroup>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!user.net30Approved}
                      onChange={async (e) => {
                        const newValue = e.target.checked;
                        try {
                          const functions = getFunctions();
                          const updateNet30 = httpsCallable(functions, "updateDoc");
                          await updateNet30({
                            docPath: `users/${user.id}`,
                            updateData: { net30Approved: newValue },
                          });
                          console.log(
                            `✅ Updated user ${user.id} Net30Approved to "${newValue}"`
                          );
                          setUser({ ...user, net30Approved: newValue });
                        } catch (err) {
                          console.error(
                            `❌ Failed to update user ${user.id}:`,
                            err
                          );
                        }
                      }}
                    />
                  }
                  label={
                    <Typography
                      variant="body1"
                      display="flex"
                      alignItems="center"
                      fontWeight={5}
                    >
                      Net30
                    </Typography>
                  }
                  sx={{ mb: -2 }}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!user.stripeFee}
                      onChange={async (e) => {
                        const newValue = e.target.checked;
                        try {
                          const functions = getFunctions();
                          const updateFee = httpsCallable(functions, "updateDoc");
                          await updateFee({
                            docPath: `users/${user.id}`,
                            updateData: { stripeFee: newValue },
                          });
                          console.log(
                            `✅ Updated user ${user.id} stripeFee to "${newValue}"`
                          );
                          setUser({ ...user, stripeFee: newValue });
                        } catch (err) {
                          console.error(
                            `❌ Failed to update user ${user.id}:`,
                            err
                          );
                        }
                      }}
                    />
                  }
                  label={
                    <Typography
                      variant="body1"
                      display="flex"
                      alignItems="center"
                      fontWeight={5}
                    >
                      Stripe fee
                    </Typography>
                  }
                  sx={{ mb: -1 }}
                />
              </FormGroup>
              {/* Price Prompt Dialog */}
              {openPricePrompt && (
                <Box
                  position="fixed"
                  top={0}
                  left={0}
                  width="100vw"
                  height="100vh"
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  bgcolor="rgba(0,0,0,0.3)"
                  zIndex={1300}
                  align="center"
                >
                  <Box bgcolor="white" p={3} borderRadius={2} boxShadow={6}>
                    <Typography variant="h6" mb={2}>
                      Set Rate
                    </Typography>
                    <TextField
                      variant="outlined"
                      label="Rate"
                      size="small"
                      fullWidth
                      value={rateInput}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (/^\d*\.?\d{0,2}$/.test(value)) {
                          setRateInput(value);
                        }
                      }}
                    />
                    {/* Add your price input and actions here */}
                    <Box display="flex" gap={1} mt={2}>
                      <Button
                        variant="outlined"
                        onClick={handleClosePricePrompt}
                      >
                        Close
                      </Button>
                      <Button
                        variant="contained"
                        color="primary"
                        onClick={async () => {
                          try {
                            const functions = getFunctions();
                            const updateUserRate = httpsCallable(
                              functions,
                              "updateDoc"
                            );
                            await updateUserRate({
                              docPath: `users/${user.id}`,
                              updateData: { rate: parseFloat(rateInput) },
                            });
                            console.log(
                              `✅ Updated user ${user.id} rate to "${rateInput}"`
                            );
                            handleClosePricePrompt();
                          } catch (err) {
                            console.error(
                              `❌ Failed to update user ${user.id}:`,
                              err
                            );
                          }
                        }}
                      >
                        Update
                      </Button>
                    </Box>
                  </Box>
                </Box>
              )}
            </Box>
          </Box>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
};

export default UserCard;
