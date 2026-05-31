import { BrowserRouter, Routes, Route, Outlet } from "react-router-dom";
import Header from "./components/Header";
import Login from './routes/Login'
import NewTransferForm from "./routes/NewTransferForm";
import ReviewTransfers from './routes/ReviewTransfers'
import AnalysisTransfers from "./routes/AnalysisTransfers";
import './App.css'

function AuthedLayout () {
  return (
    <>
      <Header />
      <Outlet />
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />

        <Route element={<AuthedLayout />}>
          <Route path="/transfer/new" element={<NewTransferForm />} />
          {<Route path="transfer/review" element={<ReviewTransfers />} />}
          <Route path="transfer/analysis" element={<AnalysisTransfers />} />
        </Route>
      </Routes>
    </BrowserRouter>

    
  );
}
