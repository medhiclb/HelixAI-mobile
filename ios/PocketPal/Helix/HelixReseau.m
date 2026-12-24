#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE(HelixReseau, RCTEventEmitter)

RCT_EXTERN_METHOD(requete:(NSString *)id options:(NSDictionary *)options)
RCT_EXTERN_METHOD(annuler:(NSString *)id)

@end
