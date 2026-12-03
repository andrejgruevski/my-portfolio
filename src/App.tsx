import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/toaster";
import HomePage from "./pages/HomePage";

const App = () => (
    <MotionConfig reducedMotion="user">
        <Toaster />
        <HomePage />
    </MotionConfig>
);

export default App;
