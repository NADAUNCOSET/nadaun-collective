import React, { useEffect, useRef } from 'react';
import { motion,  useScroll } from 'framer-motion';
import { ArrowLeft, ArrowUpRight, X } from 'lucide-react';
import { InsightsScrollContext, ScrollReveal, ScrollStory, SceneLine, StoryMedia } from './InsightsMotion';
import './insights-motion.css';
import './lab-production.css';

const SIGNAGE = [
  ['현장 설치', '스마트 TV와 현장 설치기사 1명을 기본 구성으로 사이니지 환경을 구축합니다. 매장의 화면 배치와 인터넷 연결 환경을 확인하고, 나다운이 설치 및 초기 구동을 관리합니다.'],
  ['온라인 네트워크 관리', '설치 이후에도 나다운이 네트워크와 콘텐츠 운영 환경을 관리합니다. 지점별 사진·영상 편성, 업데이트와 배포를 온라인으로 연결해 여러 매장의 운영을 일관되게 관리할 수 있도록 설계합니다.'],
  ['사진·영상 제작 플로우 자동화', '콘텐츠 제작 정보와 매장별 편성·배포 흐름을 연결해 반복 운영을 자동화합니다. 브랜드 검토와 제작 판단은 유지하면서, 매체 규격별 준비와 전달 과정에 드는 부담을 줄입니다.'],
];

interface Props { isOpen:boolean; onClose:()=>void; onBack?:()=>void; onContactClick?:()=>void; initialSection?:'overview'|'signage'; }
export default function AiInnovationLabOverlay({isOpen,onClose,onBack,onContactClick,initialSection='overview'}:Props) {

  const scrollRef=useRef<HTMLElement>(null);
  const {scrollYProgress}=useScroll({container:scrollRef});
  const jump=(id:string)=>{
    const container=scrollRef.current;
    const target=container?.querySelector<HTMLElement>(`#${id}`);
    if(container&&target)container.scrollTo({top:target.getBoundingClientRect().top-container.getBoundingClientRect().top+container.scrollTop-80,behavior:'smooth'});
  };
  useEffect(()=>{if(isOpen)scrollRef.current?.scrollTo({top:0,behavior:'auto'});},[isOpen,initialSection]);
  useEffect(()=>{
    if(!isOpen)return;
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose();};
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[isOpen,onClose]);
  if(!isOpen)return null;
  return <InsightsScrollContext.Provider value={scrollRef}>
    <motion.section ref={scrollRef} role="dialog" aria-modal="false" aria-label={initialSection==='signage'?'NADAUN Digital Signage':'NADAUN Lab'} className="lab-page collective-editorial fixed inset-0 z-[105] overflow-y-auto overflow-x-hidden" initial={{y:'100%'}} animate={{y:0}} transition={{duration:.4,ease:[.16,1,.3,1]}}>
      <header className="lab-header">
        <motion.div className="lab-progress" aria-hidden="true" style={{scaleX:scrollYProgress}}/>
        <span className="lab-wordmark">{initialSection==='signage'?'DIGITAL SIGNAGE':'NADAUN COLLECTIVE — LAB'}</span>
        {initialSection==='overview'&&<nav aria-label="Lab sections"><button onClick={()=>jump('lab-signage')}>Signage</button></nav>}
        {onBack&&<button className="lab-icon" onClick={onBack} aria-label="메인으로 돌아가기"><ArrowLeft size={19}/></button>}
        <button className="lab-icon" onClick={onClose} aria-label="랩 닫기"><X size={20}/></button>
      </header>
      <div className="lab-content">
        {initialSection==='overview'&&<ScrollStory intro={<div className="lab-opening">
          <div><p className="lab-eyebrow">Creative engineering</p><h1><SceneLine visible>정교한 제작.</SceneLine><SceneLine>명료한 운영<span className="lab-gold">.</span></SceneLine></h1><p className="lab-lead">나다운은 촬영과 연출의 전문성을 소프트웨어로 확장합니다. 작품의 사실감과 미적 완성도를 높이고, 복잡한 제작 업무를 일관된 기준으로 운영하는 시스템을 만듭니다.</p></div>
          <figure className="lab-hero-image"><img src="/hero/royal-salute.webp" alt="나다운이 촬영한 로얄살루트 제품과 전시 공간" width="667" height="1000" decoding="async"/><figcaption>NADAUN Photography · Royal Salute</figcaption></figure>
        </div>} impact={<div className="lab-statement"><p className="lab-eyebrow">Our standard</p><h2>빛과 질감.<br/>움직임과 리듬.<br/><span className="lab-gold">판단의 기준은 작품.</span></h2><p>기술은 연출 의도를 정확하게 구현하기 위한 제작 수단입니다. 실사 촬영의 빛, 재질과 공간감을 기준으로 시각화와 후반 작업을 정교하게 다듬습니다. 화면의 설득력과 브랜드에 적합한 미감을 최종 판단의 기준으로 삼습니다.</p></div>}/>}

        <section id="lab-signage" className="lab-section">
          <ScrollStory intro={<div className="lab-opening"><div><p className="lab-eyebrow">Marketing · Digital signage</p><h1><SceneLine visible>사이니지 제작.</SceneLine><SceneLine order={1}>공간을 위한 미디어.</SceneLine></h1><p className="lab-lead">스마트 TV와 설치기사 1명. 간결한 현장 구축.</p></div><StoryMedia src="/hero/pepsi-festa.webp" alt="펩시 페스타의 무대 디스플레이와 브랜드 콘텐츠" caption="콘텐츠 제작 사례 · Pepsi Festa"/></div>} impact={<div className="lab-statement"><p className="lab-eyebrow">Platform · Network · Contents</p><h2>설치된 화면에.<br/>콘텐츠가 이어지도록.</h2><p>국내외 F&B·리테일·호텔과 브랜드 공간에 적용하는 사이니지 플랫폼을 제작·공급합니다. 스마트 TV와 현장 설치기사 1명을 기본 구성으로, 나다운이 설치와 네트워크를 관리합니다. 사진·영상 제작 플로우, 콘텐츠 편성과 배포를 온라인 운영 환경에 연결해 반복 업무를 자동화합니다.</p></div>}/>
          <ScrollReveal className="lab-signage-offer"><div><p className="lab-eyebrow">제작비</p><p className="lab-signage-price">300<span>만 원</span></p><p className="lab-signage-exclusion">TV · 설치 인건비 별도</p></div><div><h3>설치와 네트워크.<br/>제작과 운영의 연결.</h3><p>스마트 TV 기반의 현장 구축과 온라인 콘텐츠 운영을 함께 설계합니다. 도입 매장, 설치 환경과 제작 범위를 확인해 구체적인 실행 구성을 안내합니다.</p><button className="lab-link" onClick={()=>{onClose();onContactClick?.();}}>사이니지 도입 문의 <ArrowUpRight size={18}/></button></div></ScrollReveal>
          <ScrollReveal className="lab-signage-types"><span>F&B</span><span>Retail</span><span>Hospitality</span><span>Brand spaces</span></ScrollReveal>
          <div className="lab-signage-grid">{SIGNAGE.map(([title,body])=><ScrollReveal key={title}><h3>{title}</h3><p>{body}</p></ScrollReveal>)}</div>
        </section>

        <section className="lab-section lab-final"><ScrollReveal><p className="lab-eyebrow">Work with NADAUN</p><h2>제작과 운영의<br/>기준을 설계합니다.</h2><button className="lab-link" onClick={()=>{onClose();onContactClick?.();}}>프로젝트 문의하기 <ArrowUpRight size={20}/></button></ScrollReveal></section>
      </div>
    </motion.section>
  </InsightsScrollContext.Provider>;
}
