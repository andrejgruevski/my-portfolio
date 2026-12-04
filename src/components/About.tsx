import { motion } from 'framer-motion';
import { useInView } from 'framer-motion';
import { useRef } from 'react';
import { Code2, GraduationCap, Globe } from 'lucide-react';

export const About = () => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: '-100px' });

  const stats = [
    { icon: Code2, label: 'Focus', value: 'Full-Stack Development' },
    { icon: GraduationCap, label: 'Education', value: 'Computer Science · FINKI' },
    { icon: Globe, label: 'Languages', value: 'Macedonian / English' },
  ];

  return (
    <section id="about" className="section-padding relative" ref={ref}>
      <div className="container-custom">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8 }}
          className="grid lg:grid-cols-2 gap-16 items-center"
        >
          {/* Left - Text Content */}
          <div>
            <span className="text-primary font-display text-sm tracking-widest uppercase mb-4 block">
              About Me
            </span>
            <h2 className="font-display text-3xl md:text-4xl font-bold mb-6">
              Turning Ideas Into
              <br />
              <span className="text-gradient">Real Applications.</span>
            </h2>
            <div className="space-y-4 text-muted-foreground leading-relaxed">
              <p>
                I'm a Computer Science student at FINKI in Skopje with a strong interest in
                both frontend and backend development. Through hands-on coursework and personal
                projects, I've built web applications using React and TypeScript on the frontend,
                and Java with Spring Boot and SQL on the backend, learning how to turn
                requirements into reliable, maintainable software.
              </p>
              <p>
                I care about clean architecture, clear code, and interfaces that feel intuitive
                to use. Beyond my studies, I keep growing professionally by exploring new tools
                and best practices, deepening my understanding of the full stack, and looking for
                opportunities to apply what I learn to real-world problems.
              </p>
            </div>
          </div>

          {/* Right - Stats Cards */}
          <div className="grid gap-4">
            {stats.map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, x: 40 }}
                animate={isInView ? { opacity: 1, x: 0 } : {}}
                transition={{ duration: 0.6, delay: 0.2 + index * 0.1 }}
                className="glass glass-hover rounded-2xl p-6 flex items-center gap-6"
              >
                <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <stat.icon className="text-primary" size={24} />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-1">{stat.label}</p>
                  <p className="font-display text-xl font-semibold">{stat.value}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
};
